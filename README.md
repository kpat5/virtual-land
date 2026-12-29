# Virtual Land

A pixel city guestbook on the blockchain. Claim a building with free test ETH, leave a message on its billboard, and click around to see who else lives there.

**[Visit the city](https://virtual-land-nine.vercel.app)** (no wallet needed to look around)

[![The pixel city at sunset, with the Burj Khalifa, the Eiffel Tower and price tags above each plot](docs/city.jpg)](https://virtual-land-nine.vercel.app)

## What you can do

- **Explore.** Turn and zoom the city, switch between sunset, day and night, and click any building to read its billboard.
- **Move in.** Buy one of 16 kinds of plot, from a city park to the Taj Mahal, and write your name, a message and an optional link.
- **Watch it grow.** Every sale opens a new plot and moves the prices, so the city never runs out of room.

It runs on Base Sepolia, a public test network, so no real money is involved. To buy a plot you need [MetaMask](https://metamask.io/download) and some [free test ETH](https://docs.base.org/get-started/get-funds).

## The rules

All of these are enforced by the [contract](contracts/PixelCity.sol), not only by the website.

- **One plot per account.** Plots can't be resold or transferred.
- **At least 12 plots are always for sale.** The six landmarks exist once. The ten ordinary kinds keep coming back.
- **Prices follow demand.** Buying a plot raises the price of its kind by 30 points. Other ordinary kinds drop by 3, and unsold landmarks climb by 3. A price stays between half and three times its usual level.
- **Billboards** hold a name of up to 20 characters, a message of 21 to 100, and an optional https link. Owners can rewrite theirs at any time.
- **The city has an owner,** the account that deployed the contract. It receives the price of every plot. Only it can hide a billboard, or revert a sale without a refund and put the plot back on the market. Hidden text is no longer shown on the site but stays readable on the blockchain.

## How it's made

| Part | Built with |
| --- | --- |
| Contract | Solidity, OpenZeppelin's ERC-721, Hardhat |
| City | Three.js, with every building made in code. It is drawn at a low resolution and scaled up to get the pixels |
| Website | Next.js, React, TypeScript |
| Wallets | ethers and MetaMask |
| Hosting | Base Sepolia for the contract, Vercel for the website |

Each purchase is tried without sending it first, so the site can give the actual reason when something would fail.

## Run it yourself

You need [Node.js](https://nodejs.org).

```shell
git clone https://github.com/kpat5/virtual-land.git
cd virtual-land
npm install
npm run city
```

This starts a blockchain on your own computer, deploys the contract and opens the app at http://localhost:3000. Press Ctrl+C to stop, which also clears that city.

Choose a **test wallet** under **Connect wallet** to buy a plot. They come with the local blockchain and hold test ETH. MetaMask works too, but its account needs test ETH from the local blockchain. If it reports a problem with the nonce after a restart, clear its activity and nonce data in its settings, under Developer tools (Advanced in older versions). The local city's owner is Hardhat's first account.

Run the contract's tests with `npm test`.

## Put your own city online

1. Run `npm run city:online -- --again` and open the page it names in the browser that has MetaMask. The account you choose there owns the new city for good. Its key never leaves MetaMask.
2. Commit `online.json`, which now holds your city's address.
3. Host the repository on a service that runs Next.js, such as Vercel.

A production build uses the city in `online.json`, and `npm run dev` uses the one on your computer. Set `NEXT_PUBLIC_NETWORK` to `online` or `local` to choose yourself.

## Where things are

| Path | What it does |
| --- | --- |
| `contracts/PixelCity.sol` | Plots, prices, buying and billboards |
| `lib/catalog.ts` | The names of the 16 kinds, and where each plot goes |
| `lib/buildings.ts` | Draws each kind of building |
| `lib/city.ts` | Draws the sky, the island and the billboards |
| `lib/chain.ts` | Wallets and contract calls |
| `lib/network.ts` | Chooses the public city or the one on this computer |

To add a kind of building, extend the lists in the contract, `lib/catalog.ts` and `lib/buildings.ts` together, in the same order.
