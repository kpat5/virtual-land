// SPDX-License-Identifier: GPL-3.0

pragma solidity >=0.7.0 <0.9.0;

import "./interfaces/events.sol";

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";

interface IPlotMarket {
    function onPlotTransferred(uint256 _id, address _to) external;
}

/// The deeds. Only the land contract that created this one can mint or sell them.
contract NFT is ERC721URIStorage, events {
    uint256 public totalCount;
    address public immutable market;

    constructor() ERC721("Pixel Plots", "PPT") {
        market = msg.sender;
    }

    modifier onlyMarket() {
        require(msg.sender == market, "Only the land contract can do this");
        _;
    }

    function mint(address _to, string memory _tokenURI, uint256 _id) external onlyMarket returns (uint256) {
        totalCount++;
        _mint(_to, _id);
        _setTokenURI(_id, _tokenURI);
        emit newNftMinted(_id, _tokenURI);
        return totalCount;
    }

    /// Moves a deed when its plot is sold, without a separate approval from the seller.
    function transferSold(address _from, address _to, uint256 _id) external onlyMarket {
        _transfer(_from, _to, _id);
    }

    /// Keeps the land contract's owner right even when a deed is sent directly.
    function _afterTokenTransfer(address _from, address _to, uint256 _firstId, uint256 _batchSize) internal override {
        super._afterTokenTransfer(_from, _to, _firstId, _batchSize);
        IPlotMarket(market).onPlotTransferred(_firstId, _to);
    }
}
