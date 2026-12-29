# Virtual Land

A pixel city guestbook. Buy a plot with test money, put your name, a message and a link on its billboard, and click around to see who else lives there. Ownership and billboards are recorded on a blockchain.

## Start it

```shell
npm install
npm run city
```

This starts a blockchain on your own computer, deploys the contract and opens the app at http://localhost:3000. Anything already running is reused. Press Ctrl+C to stop.

## How the city works

- **Each account can own one plot.** It can buy again only if the city's owner reverts its sale. Someone with several accounts can still own several plots.
- **Each plot is sold once.** It stays with its first owner, who can change its billboard at any time. Only the city's owner can undo a sale.
- **There are always at least 12 plots for sale.** Purchases open new ones at the edge of the city.
- **There are 16 kinds of plot.** Ten ordinary ones, such as parks, water parks and banks, keep coming back. The six landmarks, such as the Burj Khalifa and the Eiffel Tower, exist once.
- **Prices follow demand.** Buying a plot raises the price of its kind by 30 points. Other ordinary kinds drop by 3, and unsold landmarks climb by 3. A price stays between half and three times its usual level.
- **Billboards** hold a name of up to 20 characters, a message of 21 to 100, and an optional https link. A bought building always shows its owner's name. Click it to see the billboard.

Anyone can look around and read billboards without a wallet.

## The city's owner

The account that deploys the contract owns the city. The price of every plot goes straight to it, so the contract holds no money. The contract lets only that account do two things. Connect it and click a bought building to find them.

- **Hide billboard** replaces the name, message and link with a notice for visitors, until the owner shows them again. The text itself stays readable on the blockchain.
- **Revert sale** takes the plot back without a refund, clears its billboard and puts it up for sale at the current price.

On the local blockchain the owner is Hardhat's first account.

## Wallets

- **Test wallets** come with the local blockchain and hold test ETH. Choose one under **Connect wallet**. Use the second one to be another resident.
- **MetaMask** is switched to the local network when you connect. Its account needs test ETH from the local blockchain before it can buy.

Stopping the local blockchain clears all ownership. If MetaMask then reports a wrong nonce, clear its activity and nonce data in its settings, under Developer tools (Advanced in older versions).

## Put it online

The published site uses Base Sepolia, a public test network where ETH is free and has no value. `online.json` holds its settings and the city's address.

1. Run `npm run city:online` and open the page it names in the browser that has MetaMask. The account you choose there owns the city for good, so use a new one. Its key never leaves MetaMask.
2. Commit and push `online.json`.
3. Host the repository on any service that runs Next.js, such as Vercel. `npm run build` uses the public city, and `npm run dev` uses the one on your computer. Set `NEXT_PUBLIC_NETWORK` to `online` or `local` to choose yourself.

A changed contract needs `npm run city:online -- --again`, which starts a new, empty city.

## Where things are

| Path | What it does |
| --- | --- |
| `contracts/PixelCity.sol` | Plots, prices, buying and billboards |
| `lib/catalog.ts` | The names of the 16 kinds, and where each plot goes |
| `lib/buildings.ts` | Draws each kind of building |
| `lib/city.ts` | Draws the sky, the island and the billboards |
| `lib/chain.ts` | Wallets and contract calls |
| `lib/network.ts` | Chooses the public city or the one on this computer |

To add a kind, extend the lists in the contract, `lib/catalog.ts` and `lib/buildings.ts` together, in the same order.

## Test the contract

```shell
npm test
```
