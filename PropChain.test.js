const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PropChain", function () {
  let contract, admin, owner1, owner2, heir1, heir2;

  beforeEach(async () => {
    [admin, owner1, owner2, heir1, heir2] = await ethers.getSigners();
    const C = await ethers.getContractFactory("PropChain");
    contract = await C.deploy();
  });

  it("registers a property", async () => {
    await contract.registerProperty("My House", "MG Road Bengaluru", 1200, "QmABC", owner1.address);
    const p = await contract.getProperty(1);
    expect(p.name).to.equal("My House");
    expect(p.owner).to.equal(owner1.address);
  });

  it("rejects duplicate CID", async () => {
    await contract.registerProperty("House 1", "Location 1", 1000, "QmSAME", owner1.address);
    await expect(
      contract.registerProperty("House 2", "Location 2", 900, "QmSAME", owner2.address)
    ).to.be.revertedWith("Document already registered");
  });

  it("getMyProperties returns correct list", async () => {
    await contract.registerProperty("A", "Loc A", 100, "Qm1", owner1.address);
    await contract.registerProperty("B", "Loc B", 200, "Qm2", owner1.address);
    const props = await contract.getMyProperties(owner1.address);
    expect(props.length).to.equal(2);
  });

  it("transfers ownership", async () => {
    await contract.registerProperty("House", "Mysuru", 1000, "Qm3", owner1.address);
    await contract.connect(owner1).transferOwnership(1, owner2.address, "Sale");
    const p = await contract.getProperty(1);
    expect(p.owner).to.equal(owner2.address);
  });

  it("rejects transfer from non-owner", async () => {
    await contract.registerProperty("House", "Mysuru", 1000, "Qm4", owner1.address);
    await expect(
      contract.connect(owner2).transferOwnership(1, owner2.address, "Sale")
    ).to.be.revertedWith("Not property owner");
  });

  it("assigns nominee and executes inheritance", async () => {
    await contract.registerProperty("House", "Mysuru", 1000, "Qm5", owner1.address);
    await contract.connect(owner1).assignNominee(1, heir1.address, "Rahul", "Son");
    await contract.executeInheritance(1, [], [], [], []);
    const p = await contract.getProperty(1);
    expect(p.owner).to.equal(heir1.address);
  });

  it("executes rule-based inheritance", async () => {
    await contract.registerProperty("House", "Mysuru", 1000, "Qm6", owner1.address);
    await contract.executeInheritance(
      1,
      [heir1.address, heir2.address],
      ["Spouse", "Child"],
      [60, 40],
      ["Spouse", "Son"]
    );
    const p = await contract.getProperty(1);
    expect(p.owner).to.equal(heir1.address); // 60% share = primary
  });
});
