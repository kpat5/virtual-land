import { useTexture } from "@react-three/drei";
import { RepeatWrapping } from "three";
import { useEffect } from "react";
import type { ReactNode } from "react";

type Props = {
  width?: number;
  height?: number;
  position: [number, number, number];
  children?: ReactNode;
};

function Plane(props: Props) {
  const width = props.width ?? 14;
  const height = props.height ?? 14;
  const [map, normalMap, roughnessMap] = useTexture([
    "/textures/pavement_03_diff_1k.png",
    "/textures/pavement_03_nor_gl_1k.png",
    "/textures/pavement_03_rough_1k.png",
  ]);

  useEffect(() => {
    [map, normalMap, roughnessMap].forEach((tex) => {
      tex.wrapS = tex.wrapT = RepeatWrapping;
      tex.repeat.set(6, 6);
    });
  }, [map, normalMap, roughnessMap]);

  return (
    <mesh receiveShadow rotation-x={-Math.PI / 2} position={props.position}>
      <planeBufferGeometry args={[width, height]} />
      <meshStandardMaterial
        map={map}
        normalMap={normalMap}
        roughnessMap={roughnessMap}
      />
      {props.children}
    </mesh>
  );
}

export default Plane;
