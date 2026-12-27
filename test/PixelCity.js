const { loadFixture, setBalance } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");

const ether = (n) => ethers.utils.parseEther(String(n));
const NOBODY = ethers.constants.AddressZero;
const HELLO = ["Alice", "Hello from my little park!", "https://example.com"];
const PARK = 0;
const BURJ_KHALIFA = 1;
const WATER_PARK = 2;

/** A new account with test ETH, since each account can buy one plot. */
async function newcomer() {
  const wallet = ethers.Wallet.createRandom().connect(ethers.provider);
  await setBalance(wallet.address, ether(10));
  return wallet;
}

describe("PixelCity", function () {
  async function deployCity() {
    const [owner, alice, bob] = await ethers.getSigners();
    const city = await (await ethers.getContractFactory("PixelCity")).deploy();
    const buy = async (who, id, text = HELLO) =>
      city.connect(who).buy(id, ...text, { value: await city.priceOf(id) });
    return { city, owner, alice, bob, buy };
  }

  async function aliceOwnsThePark() {
    const all = await deployCity();
    await all.buy(all.alice, PARK);
    return all;
  }

  const allPlots = async (city) => city.getPlots(0, await city.plotCount());

  describe("Plots", function () {
    it("opens with 12 plots for sale and no owners", async function () {
      const { city } = await loadFixture(deployCity);
      const plots = await allPlots(city);
      expect(plots.length).to.equal(12);
      expect(plots.every((p) => p.owner === NOBODY && p.price.gt(0))).to.equal(true);
    });

    it("has every landmark once and keeps repeating the ordinary kinds", async function () {
      const { city } = await loadFixture(deployCity);
      const kinds = [];
      for (let id = 0; id < 106; id++) kinds.push((await city.kindOf(id)).toNumber());
      for (let kind = 0; kind < 16; kind++) {
        expect(kinds.filter((k) => k === kind).length).to.equal(kind < 10 ? 10 : 1);
      }
      expect(kinds.slice(0, 12)).to.deep.equal([0, 10, 1, 2, 3, 11, 4, 5, 6, 12, 7, 8]);
    });

    it("opens a new plot with every sale, so 12 are always for sale", async function () {
      const { city, buy } = await loadFixture(deployCity);
      for (let id = 0; id < 30; id++) {
        await buy(await newcomer(), id);
        const plots = await allPlots(city);
        expect(plots.length).to.equal(13 + id);
        expect(plots.filter((p) => p.owner === NOBODY).length).to.equal(12);
      }
    });

    it("reads any range, and nothing past the end", async function () {
      const { city } = await loadFixture(deployCity);
      expect((await city.getPlots(10, 500)).length).to.equal(2);
      expect((await city.getPlots(12, 500)).length).to.equal(0);
    });
  });

  describe("Buying", function () {
    it("records the owner, price and billboard, and pays the city", async function () {
      const { city, owner, alice, buy } = await loadFixture(deployCity);
      await expect(() => buy(alice, PARK)).to.changeEtherBalances(
        [alice, owner],
        [ether(-0.002), ether(0.002)]
      );
      const [plot] = await city.getPlots(0, 1);
      expect(plot.owner).to.equal(alice.address);
      expect(plot.price).to.equal(ether(0.002));
      expect([...plot.billboard]).to.deep.equal(HELLO);
      expect(await city.ownerOf(PARK)).to.equal(alice.address);
    });

    it("never sells the same plot twice", async function () {
      const { city, alice, bob } = await loadFixture(aliceOwnsThePark);
      for (const who of [alice, bob]) {
        await expect(
          city.connect(who).buy(PARK, ...HELLO, { value: ether(1) })
        ).to.be.revertedWith("This plot is already owned");
      }
    });

    it("sells one plot to each account, and another only after a reverted sale", async function () {
      const { city, owner, alice, buy } = await loadFixture(aliceOwnsThePark);
      const refused = "This account already owns a plot. Each account can have one";
      await expect(buy(alice, WATER_PARK)).to.be.revertedWith(refused);
      await city.revertSale(PARK);
      await buy(alice, WATER_PARK);
      expect(await city.ownerOf(WATER_PARK)).to.equal(alice.address);
      // The city's owner gets no exception.
      await buy(owner, PARK);
      await expect(buy(owner, 3)).to.be.revertedWith(refused);
    });

    it("keeps a deed with its first owner", async function () {
      const { city, alice, bob } = await loadFixture(aliceOwnsThePark);
      await expect(
        city.connect(alice).transferFrom(alice.address, bob.address, PARK)
      ).to.be.revertedWith("A plot stays with its first owner");
    });

    it("rejects too little money and plots that are not open yet", async function () {
      const { city, alice } = await loadFixture(deployCity);
      await expect(
        city.connect(alice).buy(PARK, ...HELLO, { value: ether(0.0019) })
      ).to.be.revertedWith("The price has just gone up. Please try again");
      await expect(
        city.connect(alice).buy(12, ...HELLO, { value: ether(1) })
      ).to.be.revertedWith("This plot does not exist yet");
    });

    it("returns anything paid above the price", async function () {
      const { city, alice } = await loadFixture(deployCity);
      await expect(
        city.connect(alice).buy(PARK, ...HELLO, { value: ether(1) })
      ).to.changeEtherBalance(alice, ether(-0.002));
    });
  });

  describe("Prices", function () {
    it("raises the kind that sold and landmarks, and lowers the rest", async function () {
      const { city, alice, buy } = await loadFixture(deployCity);
      await buy(alice, PARK);
      // The next park is plot 13 or later, so look it up by kind.
      let nextPark = 1;
      while (!(await city.kindOf(nextPark)).eq(0)) nextPark++;
      expect(await city.priceOf(nextPark)).to.equal(ether(0.0026));
      expect(await city.priceOf(BURJ_KHALIFA)).to.equal(ether(0.0206));
      expect(await city.priceOf(WATER_PARK)).to.equal(ether(0.0038));
      expect(await city.priceOf(PARK)).to.equal(ether(0.002));
    });

    it("stays between half and three times the usual price", async function () {
      const { city, buy } = await loadFixture(deployCity);
      // Buys everything except the Burj Khalifa and the first water park.
      for (let id = 0; id < 90; id++) {
        if (id !== BURJ_KHALIFA && (await city.kindOf(id)).toNumber() !== 1) await buy(await newcomer(), id);
      }
      expect(await city.priceOf(BURJ_KHALIFA)).to.equal(ether(0.06));
      expect(await city.priceOf(WATER_PARK)).to.equal(ether(0.002));
    });
  });

  describe("Billboards", function () {
    it("lets only the owner change the text", async function () {
      const { city, alice, bob } = await loadFixture(aliceOwnsThePark);
      const next = ["Al", "I have changed my mind about this", ""];
      await city.connect(alice).setBillboard(PARK, ...next);
      expect([...(await city.getPlots(0, 1))[0].billboard]).to.deep.equal(next);
      const refused = "Only the owner can change this billboard";
      await expect(city.connect(bob).setBillboard(PARK, ...next)).to.be.revertedWith(refused);
      await expect(city.connect(bob).setBillboard(3, ...next)).to.be.revertedWith(refused);
    });

    it("needs a message of 21 to 100 characters", async function () {
      const { city, alice } = await loadFixture(aliceOwnsThePark);
      const write = (message) => city.connect(alice).setBillboard(PARK, "Al", message, "");
      const refused = "The message must have 21 to 100 characters";
      for (const bad of ["", "x".repeat(20), "é".repeat(20), "x".repeat(101)]) {
        await expect(write(bad)).to.be.revertedWith(refused);
      }
      for (const good of ["x".repeat(21), "é".repeat(21), "🏙".repeat(100)]) await write(good);
    });

    it("checks the name and the link", async function () {
      const { city, alice } = await loadFixture(aliceOwnsThePark);
      const write = (name, link) => city.connect(alice).setBillboard(PARK, name, HELLO[1], link);
      for (const bad of ["", "x".repeat(21)]) {
        await expect(write(bad, "")).to.be.revertedWith("The name must have 1 to 20 characters");
      }
      const refused = "The link must start with https:// and have at most 100 characters";
      for (const bad of ["javascript:alert(1)", "http://a.com", "https://", "https://" + "x".repeat(93)]) {
        await expect(write("Al", bad)).to.be.revertedWith(refused);
      }
    });
  });

  describe("The city's owner", function () {
    const ONLY_CITY = "Only the city's owner can do this";

    it("is the only one who can hide billboards or revert sales", async function () {
      const { city, alice, bob } = await loadFixture(aliceOwnsThePark);
      for (const who of [alice, bob]) {
        await expect(city.connect(who).setHidden(PARK, true)).to.be.revertedWith(ONLY_CITY);
        await expect(city.connect(who).revertSale(PARK)).to.be.revertedWith(ONLY_CITY);
      }
      expect(await city.ownerOf(PARK)).to.equal(alice.address);
    });

    it("hides a billboard until it is shown again, whatever the text", async function () {
      const { city, alice } = await loadFixture(aliceOwnsThePark);
      const isHidden = async () => (await city.getPlots(0, 1))[0].hidden;
      expect(await isHidden()).to.equal(false);
      await city.setHidden(PARK, true);
      await city.connect(alice).setBillboard(PARK, ...HELLO);
      expect(await isHidden()).to.equal(true);
      await city.setHidden(PARK, false);
      expect(await isHidden()).to.equal(false);
    });

    it("reverts a sale without a refund and sells the plot again", async function () {
      const { city, owner, alice, bob, buy } = await loadFixture(aliceOwnsThePark);
      await city.setHidden(PARK, true);
      await expect(city.revertSale(PARK)).to.changeEtherBalances([alice, city], [0, 0]);
      const [plot] = await city.getPlots(0, 1);
      expect(plot.owner).to.equal(NOBODY);
      expect(plot.price).to.equal(ether(0.0026));
      expect([...plot.billboard]).to.deep.equal(["", "", ""]);
      expect(plot.hidden).to.equal(false);
      await expect(city.connect(alice).setBillboard(PARK, ...HELLO)).to.be.reverted;

      await expect(() => buy(bob, PARK)).to.changeEtherBalance(owner, ether(0.0026));
      expect(await city.ownerOf(PARK)).to.equal(bob.address);
    });

    it("keeps every other plot, and never has fewer than 12 for sale", async function () {
      const { city, buy } = await loadFixture(deployCity);
      const forSale = async () => (await allPlots(city)).filter((p) => p.owner === NOBODY).length;
      const buyers = [];
      for (let id = 0; id < 5; id++) {
        buyers.push(await newcomer());
        await buy(buyers[id], id);
      }
      await city.revertSale(1);
      await city.revertSale(2);
      expect(await forSale()).to.equal(14);
      expect(await city.ownerOf(4)).to.equal(buyers[4].address);
      for (const id of [2, 1, 5, 16]) {
        await buy(await newcomer(), id);
        expect(await forSale()).to.be.at.least(12);
      }
      expect(await forSale()).to.equal(12);
      expect(await city.plotCount()).to.equal(19);
    });

    it("can't hide or revert a plot that nobody owns", async function () {
      const { city } = await loadFixture(deployCity);
      for (const id of [PARK, 500]) {
        await expect(city.setHidden(id, true)).to.be.revertedWith("This plot is not owned");
        await expect(city.revertSale(id)).to.be.revertedWith("This plot is not owned");
      }
    });
  });
});
