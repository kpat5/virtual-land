const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");

const ether = (n) => ethers.utils.parseEther(String(n));
const NOBODY = ethers.constants.AddressZero;

describe("BuyLand", function () {
  async function deployCity() {
    const [city, alice, bob] = await ethers.getSigners();
    const land = await (await ethers.getContractFactory("BuyLand")).deploy();
    await land.addPlot(0, [1, 1, 2], [-2, -2, 1], ether(1), "plot-0");
    const nft = await ethers.getContractAt("NFT", await land.nft());
    return { land, nft, city, alice, bob };
  }

  async function aliceOwnsPlot() {
    const all = await deployCity();
    await all.land.connect(all.alice).buy(0, { value: ether(1) });
    return all;
  }

  const expectPlot = async (land, owner, price, forSale) => {
    const plot = await land.getPlot(0);
    expect(plot.plotOwner).to.equal(owner);
    expect(plot.price).to.equal(ether(price));
    expect(plot.forSale).to.equal(forSale);
  };

  describe("Adding plots", function () {
    it("lists a new plot at the city's price", async function () {
      const { land } = await loadFixture(deployCity);
      await expectPlot(land, NOBODY, 1, true);
    });

    it("only lets the city owner add plots, once each, with a price", async function () {
      const { land, alice } = await loadFixture(deployCity);
      const add = (who, id, price) =>
        land.connect(who).addPlot(id, [1, 1, 1], [0, 0, 0], price, "x");
      await expect(add(alice, 1, 1)).to.be.revertedWith("Only the city owner can add plots");
      const [city] = await ethers.getSigners();
      await expect(add(city, 0, 1)).to.be.revertedWith("This plot already exists");
      await expect(add(city, 1, 0)).to.be.revertedWith("The price must be above zero");
    });
  });

  describe("First purchase", function () {
    it("gives the buyer the deed and pays the city", async function () {
      const { land, nft, city, alice } = await loadFixture(deployCity);
      await expect(land.connect(alice).buy(0, { value: ether(1) })).to.changeEtherBalances(
        [alice, city],
        [ether(-1), ether(1)]
      );
      expect(await nft.ownerOf(0)).to.equal(alice.address);
      expect(await nft.tokenURI(0)).to.equal("plot-0");
      await expectPlot(land, alice.address, 1, false);
    });

    it("rejects any amount other than the price", async function () {
      const { land, alice } = await loadFixture(deployCity);
      for (const value of [0, ether(0.5), ether(2)]) {
        await expect(land.connect(alice).buy(0, { value })).to.be.revertedWith(
          "Please send the required amount to purchase property"
        );
      }
    });

    it("rejects a plot that does not exist", async function () {
      const { land, alice } = await loadFixture(deployCity);
      await expect(land.connect(alice).buy(9)).to.be.revertedWith("This plot does not exist");
    });
  });

  describe("Resale", function () {
    it("moves the deed and pays the seller the new price", async function () {
      const { land, nft, alice, bob } = await loadFixture(aliceOwnsPlot);
      await land.connect(alice).setPrice(0, ether(3));
      await expectPlot(land, alice.address, 3, true);
      await expect(land.connect(bob).buy(0, { value: ether(3) })).to.changeEtherBalances(
        [bob, alice],
        [ether(-3), ether(3)]
      );
      expect(await nft.ownerOf(0)).to.equal(bob.address);
      await expectPlot(land, bob.address, 3, false);
    });

    it("rejects underpaying, unlisted plots and buying your own plot", async function () {
      const { land, alice, bob } = await loadFixture(aliceOwnsPlot);
      await expect(land.connect(bob).buy(0, { value: ether(1) })).to.be.revertedWith(
        "The property is not for sale"
      );
      await land.connect(alice).setPrice(0, ether(3));
      await expect(land.connect(bob).buy(0, { value: ether(1) })).to.be.revertedWith(
        "Please send the required amount to purchase property"
      );
      await expect(land.connect(alice).buy(0, { value: ether(3) })).to.be.revertedWith(
        "You already own this property"
      );
    });

    it("only lets the plot's owner list it or take it off sale", async function () {
      const { land, alice, bob } = await loadFixture(aliceOwnsPlot);
      const notOwner = "You are not the owner of this property";
      await expect(land.connect(bob).setPrice(0, ether(1))).to.be.revertedWith(notOwner);
      await expect(land.connect(alice).setPrice(0, 0)).to.be.revertedWith("The price must be above zero");
      await land.connect(alice).setPrice(0, ether(3));
      await expect(land.connect(bob).cancelSale(0)).to.be.revertedWith(notOwner);
      await land.connect(alice).cancelSale(0);
      await expectPlot(land, alice.address, 3, false);
    });
  });

  describe("Deeds", function () {
    it("follows a deed that is sent directly, and takes the plot off sale", async function () {
      const { land, nft, alice, bob } = await loadFixture(aliceOwnsPlot);
      await land.connect(alice).setPrice(0, ether(3));
      await nft.connect(alice).transferFrom(alice.address, bob.address, 0);
      await expectPlot(land, bob.address, 3, false);
    });

    it("cannot be minted, moved or reassigned from outside", async function () {
      const { land, nft, alice, bob } = await loadFixture(aliceOwnsPlot);
      const onlyLand = "Only the land contract can do this";
      await expect(nft.connect(bob).mint(bob.address, "x", 5)).to.be.revertedWith(onlyLand);
      await expect(nft.connect(bob).transferSold(alice.address, bob.address, 0)).to.be.revertedWith(onlyLand);
      await expect(land.connect(bob).onPlotTransferred(0, bob.address)).to.be.revertedWith(
        "Only the deed contract can do this"
      );
    });
  });
});
