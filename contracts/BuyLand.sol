// SPDX-License-Identifier: GPL-3.0

pragma solidity >=0.7.0 <0.9.0;

import "./interfaces/events.sol";
import "./Land.sol";

contract BuyLand is Land, events {
    /// Puts a new plot on the market. Only the city's owner sets the first price.
    function addPlot(
        uint256 _id,
        int256[3] calldata _dimension,
        int256[3] calldata _position,
        uint256 _price,
        string calldata _URI
    ) external {
        require(msg.sender == owner, "Only the city owner can add plots");
        LandLibrary.Plot storage plot = plots[_id];
        require(plot.basePrice == 0, "This plot already exists");
        require(_price > 0, "The price must be above zero");
        plot.dimensionX = _dimension[0];
        plot.dimensionY = _dimension[1];
        plot.dimensionZ = _dimension[2];
        plot.positionX = _position[0];
        plot.positionY = _position[1];
        plot.positionZ = _position[2];
        plot.basePrice = _price;
        plot.price = _price;
        plot.URI = _URI;
        plot.status = LandLibrary.Status.forSale;
    }

    function buy(uint256 _id) external payable {
        LandLibrary.Plot storage plot = plots[_id];
        address payable seller = plot.plotOwner;
        require(plot.basePrice > 0, "This plot does not exist");
        require(seller != msg.sender, "You already own this property");
        require(plot.status == LandLibrary.Status.forSale, "The property is not for sale");
        require(msg.value == plot.price, "Please send the required amount to purchase property");

        // The deed's transfer records the new owner and takes the plot off sale.
        if (seller == address(0)) {
            nft.mint(msg.sender, plot.URI, _id);
        } else {
            nft.transferSold(seller, msg.sender, _id);
        }
        emit nftBought(_id, msg.sender, seller, msg.value, plot.URI);

        (bool paid, ) = (seller == address(0) ? owner : seller).call{value: msg.value}("");
        require(paid, "The seller could not be paid");
    }

    function setPrice(uint256 _id, uint256 _price) external _isOwnerOfPlot(_id) {
        require(_price > 0, "The price must be above zero");
        plots[_id].price = _price;
        plots[_id].status = LandLibrary.Status.forSale;
        emit priceSet(_id, msg.sender, _price);
    }

    function cancelSale(uint256 _id) external _isOwnerOfPlot(_id) {
        plots[_id].status = LandLibrary.Status.notForSale;
        emit saleCancelled(_id, msg.sender);
    }
}
