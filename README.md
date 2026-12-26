# Virtual Land

A pixel-art island city where each plot is a deed (NFT) you can buy, list and resell on a blockchain that runs on your own computer.

## Start it

```shell
npm install
npm run city
```

This starts the local blockchain, deploys the contract, puts the plots up for sale and opens the app at http://localhost:3000. Anything already running is reused. Press Ctrl+C to stop.

## Wallets

- **Test wallets** come with the local blockchain and hold test ETH. Choose one under **Connect wallet**. Use the second one to try a resale.
- **MetaMask** is switched to the local network when you connect. Its account needs test ETH from the local blockchain before it can buy.

Stopping the local blockchain clears all ownership. If MetaMask then reports a wrong nonce, clear its activity data under Settings, Advanced.

## Where things are

| Path | What it does |
| --- | --- |
| `contracts/BuyLand.sol` | Adding, buying, listing and unlisting plots |
| `contracts/NFT.sol` | The deeds |
| `contracts/Bid.sol` | Unfinished bidding, not used by the app |
| `data.json` | The plots: name, position, size and first price in ETH |
| `lib/city.ts` | Draws the city |
| `lib/chain.ts` | Wallets and contract calls |

A plot's first price is set when the contract is deployed, so restart the local blockchain after changing `data.json`.

## Test the contract

```shell
npm test
```
