// SPDX-License-Identifier: GPL-3.0

pragma solidity >=0.7.0 <0.9.0;

import "./NFT.sol";
import "./libraries/LandLibrary.sol";

contract Land is IPlotMarket {
    address payable owner;
    NFT public nft = new NFT();

    constructor() {
        owner = payable(msg.sender);
    }

    mapping(uint256 => LandLibrary.Plot) public plots;

    modifier _isOwnerOfPlot(uint256 _id) {
        require(plots[_id].plotOwner == msg.sender, "You are not the owner of this property");
        _;
    }

    function onPlotTransferred(uint256 _id, address _to) external override {
        require(msg.sender == address(nft), "Only the deed contract can do this");
        plots[_id].plotOwner = payable(_to);
        plots[_id].status = LandLibrary.Status.notForSale;
    }

    function getStatus(uint256 _id) public view returns (uint256) {
        return uint256(plots[_id].status);
    }

    function getPrice(uint256 _id) public view returns (uint256) {
        return plots[_id].price;
    }

    function isOwner(uint256 _id) public view returns (bool) {
        return plots[_id].plotOwner == msg.sender;
    }

    function getOwnerDetails(uint256 _id) public view returns (address, bool) {
        return (plots[_id].plotOwner, isOwner(_id));
    }

    /// Everything the plot card shows. An unsold plot has no owner and is for sale.
    function getPlot(uint256 _id) public view returns (address plotOwner, uint256 price, bool forSale) {
        LandLibrary.Plot storage plot = plots[_id];
        return (plot.plotOwner, plot.price, plot.status == LandLibrary.Status.forSale);
    }

    function getBidDetails(uint256 _id) public view returns (address, uint256, address) {
        return (plots[_id].plotOwner, plots[_id].bid.currBidAmt, plots[_id].bid.currBid);
    }
}
