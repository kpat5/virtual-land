import { useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { ethers } from "ethers";
import landAbi from "../artifacts/contracts/BuyLand.sol/BuyLand.json";
import { landAddress, rpcUrl } from "../config";
import { Color } from "three";
import type { ToastType } from "./Toast";

type Props = {
  uid: string;
  isTesting: boolean;
  position: [number, number, number];
  dimensions: [number, number, number];
  price: number;
  account: string;
  setLandId: (val: string) => void;
  setOwner: (val: string) => void;
  setIsOwner: (val: boolean) => void;
  notify: (message: string, type?: ToastType) => void;
};

const PLOT_TINTS = ["#c9b79c", "#b3c9a4", "#a9c1d9", "#d9c39a"];

const readProvider = new ethers.providers.JsonRpcProvider(rpcUrl);

const AnimatedBox: React.FC<Props> = (props) => {
  const map = useTexture("/textures/pavement_03_diff_1k.png");
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const tint = PLOT_TINTS[parseInt(props.uid, 10) % PLOT_TINTS.length];
  const baseColor = new Color(tint);
  const color = hovered ? baseColor.clone().offsetHSL(0, 0, 0.12) : baseColor;

  const onClickHandler = async () => {
    props.setLandId(props.uid);
    try {
      const contract = new ethers.Contract(landAddress, landAbi.abi, readProvider);
      const [owner, isOwn] = await contract.getOwnerDetails(
        props.uid,
        props.account ? { from: props.account } : {}
      );
      props.setOwner(owner);
      props.setIsOwner(isOwn);
    } catch (err) {
      console.log(err);
      props.notify(
        "Couldn't load plot details. Is the local chain running?",
        "error"
      );
    }
  };

  return (
    <mesh
      ref={meshRef}
      position={props.position}
      onClick={onClickHandler}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
      castShadow
      scale={[1, 1, 1]}
    >
      <boxGeometry args={props.dimensions} />
      <meshStandardMaterial map={map} color={color} />
    </mesh>
  );
};

export default AnimatedBox;
