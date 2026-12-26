import { Canvas } from "@react-three/fiber";
import AnimatedBox from "@/components/AnimatedBox";
import { useState } from "react";
import { OrbitControls, Sky } from "@react-three/drei";
import Web3Modal from "web3modal";
import { ethers } from "ethers";
import landAbi from "../artifacts/contracts/BuyLand.sol/BuyLand.json";
import { landAddress } from "../config";
import Plane from "../components/Plane";
import InfoBox from "../components/InfoBox";
import Toast, { ToastMessage, ToastType } from "../components/Toast";
let data = require("../data.json");

async function connectWallet(
  setAccount: (val: string) => void,
  notify: (message: string, type?: ToastType) => void
) {
  try {
    if (!window.ethereum) {
      notify("No wallet found. Please install MetaMask.", "error");
      return;
    }
    const web3Modal = new Web3Modal();
    const connection = await web3Modal.connect();
    const provider = new ethers.providers.Web3Provider(connection);
    const signer = provider.getSigner();
    const address = await signer.getAddress();
    setAccount(address);
    notify("Wallet connected", "success");
  } catch (err) {
    console.log(err);
    notify("Wallet connection was rejected.", "error");
  }
}

async function buyPlot(
  id: string,
  account: string,
  notify: (message: string, type?: ToastType) => void
) {
  if (!account) {
    notify("Connect your wallet to buy a plot", "error");
    return;
  }
  try {
    const { ethereum } = window;
    if (!ethereum) {
      notify("No wallet found. Please install MetaMask.", "error");
      return;
    }
    const provider = new ethers.providers.Web3Provider(ethereum);
    const signer = provider.getSigner();
    const contract = new ethers.Contract(landAddress, landAbi.abi, signer);
    let newPrice = await contract.getPrice(id);
    let dim = data[id].dimension;
    let pos = data[id].position;
    let basePrice = data[id].price;
    basePrice = ethers.utils.parseUnits(basePrice, "ether").toString();
    if (newPrice == 0) newPrice = basePrice;
    else {
      newPrice = ethers.utils.parseUnits(newPrice, "ether");
      newPrice = newPrice.toString();
    }
    const tx = await contract.buy(
      id,
      Math.round(dim[0]),
      Math.round(dim[1]),
      Math.round(dim[2]),
      Math.round(pos[0]),
      Math.round(pos[1]),
      Math.round(pos[2]),
      basePrice,
      `plot-${id}`,
      {
        value: newPrice,
      }
    );
    await tx.wait();
    notify("Plot purchased successfully!", "success");
  } catch (err: any) {
    console.log(err);
    const reason =
      err?.reason || err?.error?.message || err?.data?.message || "";
    if (err?.code === "ACTION_REJECTED" || err?.code === 4001) {
      notify("Transaction was rejected.", "error");
    } else if (reason) {
      notify(reason.replace("execution reverted: ", ""), "error");
    } else {
      notify("Purchase failed. Please try again.", "error");
    }
  }
}

export default function Home() {
  const testing = false;
  const [landId, setLandId] = useState("");
  const [owner, setOwner] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [forSale, setForSale] = useState();
  const [forBid, setForBid] = useState();
  const [account, setAccount] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = (message: string, type: ToastType = "info") => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), message, type }]);
  };
  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-gray-200 shadow-sm z-10">
        <h1 className="text-2xl font-bold text-gray-900">Virtual Land</h1>
        <button
          type="button"
          onClick={() => connectWallet(setAccount, notify)}
          className="text-white bg-indigo-600 hover:bg-indigo-700 font-semibold text-sm px-4 py-2 rounded shadow"
        >
          {account
            ? `${account.slice(0, 6)}...${account.slice(-4)}`
            : "Connect Wallet"}
        </button>
      </header>

      <div className="scene-canvas relative flex-1">
        <Canvas shadows camera={{ position: [8, 8, 10], fov: 45 }}>
          <Sky distance={450000} sunPosition={[10, 6, 8]} turbidity={3} rayleigh={0.8} />
          {testing ? <axesHelper visible={testing} args={[2]} /> : null}
          {testing ? <gridHelper visible={testing} args={[10, 10]} /> : null}
          <OrbitControls
            enableDamping
            dampingFactor={0.08}
            minDistance={6}
            maxDistance={25}
            minPolarAngle={0.2}
            maxPolarAngle={Math.PI / 2 - 0.05}
          />
          <ambientLight intensity={0.6} />
          <directionalLight
            position={[8, 12, 6]}
            intensity={1.1}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
          />
          <Plane width={14} height={14} position={[0, 0, 0]}>
            {data.map(
              (box: {
                id: string;
                position: [number, number, number];
                dimension: [number, number, number];
                price: number;
              }) => {
                return (
                  <AnimatedBox
                    key={box.id}
                    uid={box.id}
                    isTesting={testing}
                    position={box.position}
                    dimensions={box.dimension}
                    price={box.price}
                    account={account}
                    notify={notify}
                    setLandId={setLandId}
                    setOwner={setOwner}
                    setIsOwner={setIsOwner}
                  />
                );
              }
            )}
          </Plane>
        </Canvas>

        <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-gray-200 bg-white/90 px-4 py-2 text-sm text-gray-700 shadow-lg backdrop-blur">
          Click a plot to view details
        </div>
      </div>

      {landId && (
        <InfoBox
          landId={landId}
          price={data[landId]?.price}
          owner={owner}
          isOwner={isOwner}
          onClose={() => setLandId("")}
          onBuy={() => buyPlot(landId, account, notify)}
        />
      )}

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
