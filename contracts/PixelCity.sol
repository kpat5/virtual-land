// SPDX-License-Identifier: GPL-3.0

pragma solidity ^0.8.17;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// A city that never runs out of plots. Each account can own one plot, and
/// writes on its billboard. Each plot is sold once. Sales open more plots and move the prices of the
/// ones that are left. Whoever deployed the city can hide a billboard, or take
/// a plot back and put it up for sale again.
contract PixelCity is ERC721 {
    struct Billboard {
        string name;
        string message;
        string link;
    }

    struct Plot {
        address owner; // Zero while the plot is for sale
        uint256 kind;
        uint256 price; // What it costs now, or what its owner paid
        uint256 demand; // The kind's current price, in percent of its usual one
        Billboard billboard;
        bool hidden; // The city asks apps not to show the billboard
    }

    /// At least this many plots are for sale at any time.
    uint256 public constant OPEN_PLOTS = 12;

    // Kinds 0 to 9 are ordinary and come round again and again. Kinds 10 to 15
    // are landmarks, and the city has one of each. lib/catalog.ts names them.
    uint256 private constant ORDINARY = 10;
    uint256 private constant KINDS = 16;

    // Demand moves in points of a kind's usual price.
    uint16 private constant USUAL = 100;
    uint16 private constant LOWEST = 50;
    uint16 private constant HIGHEST = 300;
    uint16 private constant RISE = 30; // The kind that was just bought
    uint16 private constant DRIFT = 3; // Down for other kinds, up for landmarks

    address payable public immutable city;
    /// Plots 0 to plotCount - 1 exist.
    uint256 public plotCount = OPEN_PLOTS;
    uint256 private owned;
    uint16[KINDS] private demand;
    mapping(uint256 => uint256) private paid;
    mapping(uint256 => Billboard) private billboards;
    mapping(uint256 => bool) private hidden;

    event PlotBought(uint256 indexed id, address indexed buyer, uint256 kind, uint256 price);
    event BillboardChanged(uint256 indexed id);
    event BillboardHidden(uint256 indexed id, bool hidden);
    event SaleReverted(uint256 indexed id, address indexed buyer);

    modifier onlyCity() {
        require(msg.sender == city, "Only the city's owner can do this");
        _;
    }

    constructor() ERC721("Pixel City Plots", "PIXEL") {
        city = payable(msg.sender);
        for (uint256 i = 0; i < KINDS; i++) demand[i] = USUAL;
    }

    /* ---------- Reading the city ---------- */

    /// Every fourth plot is a landmark, until each has had its turn.
    function kindOf(uint256 _id) public pure returns (uint256) {
        uint256 landmarks = KINDS - ORDINARY;
        if (_id % 4 == 1 && _id / 4 < landmarks) return ORDINARY + _id / 4;
        uint256 before = (_id + 2) / 4;
        return (_id - (before < landmarks ? before : landmarks)) % ORDINARY;
    }

    function priceOf(uint256 _id) public view returns (uint256) {
        if (_exists(_id)) return paid[_id];
        uint256 kind = kindOf(_id);
        // Rounded to 0.0001 ETH, so that the app can show the exact price.
        return ((usualPrice(kind) * demand[kind]) / 100 / 1e14) * 1e14;
    }

    /// The plots from _from up to, but not including, _to.
    function getPlots(uint256 _from, uint256 _to) external view returns (Plot[] memory plots) {
        if (_to > plotCount) _to = plotCount;
        if (_from >= _to) return plots;
        plots = new Plot[](_to - _from);
        for (uint256 id = _from; id < _to; id++) {
            uint256 kind = kindOf(id);
            plots[id - _from] = Plot(
                _ownerOf(id),
                kind,
                priceOf(id),
                demand[kind],
                billboards[id],
                hidden[id]
            );
        }
    }

    function usualPrice(uint256 _kind) private pure returns (uint256) {
        // One byte for each kind, in thousandths of an ETH.
        bytes memory prices = hex"020405030304050406061410100c0a0c";
        return uint256(uint8(prices[_kind])) * 1e15;
    }

    /* ---------- Buying and writing ---------- */

    /// Send at least the current price. Anything above it comes back, and the
    /// price itself goes straight to the city's owner.
    function buy(
        uint256 _id,
        string calldata _name,
        string calldata _message,
        string calldata _link
    ) external payable {
        require(_id < plotCount, "This plot does not exist yet");
        require(!_exists(_id), "This plot is already owned");
        require(balanceOf(msg.sender) == 0, "This account already owns a plot. Each account can have one");
        uint256 price = priceOf(_id);
        require(msg.value >= price, "The price has just gone up. Please try again");

        paid[_id] = price;
        write(_id, _name, _message, _link);
        owned++;
        // A plot that was taken back is one more for sale, so none opens then.
        if (plotCount - owned < OPEN_PLOTS) plotCount++;
        moveDemand(kindOf(_id));
        _mint(msg.sender, _id);
        emit PlotBought(_id, msg.sender, kindOf(_id), price);

        (bool ok, ) = city.call{value: price}("");
        require(ok, "The city could not be paid");
        if (msg.value > price) {
            (ok, ) = msg.sender.call{value: msg.value - price}("");
            require(ok, "The change could not be returned");
        }
    }

    function setBillboard(
        uint256 _id,
        string calldata _name,
        string calldata _message,
        string calldata _link
    ) external {
        require(_ownerOf(_id) == msg.sender, "Only the owner can change this billboard");
        write(_id, _name, _message, _link);
    }

    /* ---------- For the city's owner ---------- */

    /// Hides a billboard, or shows it again. It stays hidden when the plot's
    /// owner changes the text. The text can still be read on the blockchain.
    function setHidden(uint256 _id, bool _hidden) external onlyCity {
        require(_exists(_id), "This plot is not owned");
        hidden[_id] = _hidden;
        emit BillboardHidden(_id, _hidden);
    }

    /// Takes a plot from its owner and puts it up for sale again, with an empty
    /// billboard and at the current price. The buyer gets no money back.
    function revertSale(uint256 _id) external onlyCity {
        require(_exists(_id), "This plot is not owned");
        address buyer = _ownerOf(_id);
        _burn(_id);
        owned--;
        delete paid[_id];
        delete billboards[_id];
        delete hidden[_id];
        emit SaleReverted(_id, buyer);
    }

    /* ---------- Helpers ---------- */

    function write(
        uint256 _id,
        string calldata _name,
        string calldata _message,
        string calldata _link
    ) private {
        uint256 nameLength = lengthOf(_name);
        require(nameLength > 0 && nameLength <= 20, "The name must have 1 to 20 characters");
        uint256 messageLength = lengthOf(_message);
        require(
            messageLength > 20 && messageLength <= 100,
            "The message must have 21 to 100 characters"
        );
        bytes calldata link = bytes(_link);
        require(
            link.length == 0 ||
                (link.length > 8 && link.length <= 100 && bytes8(link[:8]) == "https://"),
            "The link must start with https:// and have at most 100 characters"
        );
        billboards[_id] = Billboard(_name, _message, _link);
        emit BillboardChanged(_id);
    }

    /// Counts characters rather than bytes, so accents and emoji count once.
    function lengthOf(string calldata _text) private pure returns (uint256 length) {
        bytes calldata text = bytes(_text);
        require(text.length <= 400, "The text is too long");
        for (uint256 i = 0; i < text.length; i++) {
            if (text[i] & 0xC0 != 0x80) length++;
        }
    }

    function moveDemand(uint256 _bought) private {
        uint16[KINDS] memory next = demand;
        for (uint256 i = 0; i < KINDS; i++) {
            if (i == _bought) next[i] += RISE;
            else if (i >= ORDINARY) next[i] += DRIFT;
            else next[i] -= DRIFT;
            if (next[i] > HIGHEST) next[i] = HIGHEST;
            if (next[i] < LOWEST) next[i] = LOWEST;
        }
        demand = next;
    }

    /// Deeds cannot move to another owner. Only revertSale can end one.
    function _beforeTokenTransfer(
        address _from,
        address _to,
        uint256 _firstId,
        uint256 _batchSize
    ) internal override {
        require(_from == address(0) || _to == address(0), "A plot stays with its first owner");
        super._beforeTokenTransfer(_from, _to, _firstId, _batchSize);
    }
}
