import { useEffect, useRef } from "react";
import { City, createCity, Mood, Sign } from "../lib/city";
import styles from "../styles/City.module.css";

type Props = {
  positions: number[][];
  signs: Sign[];
  mood: Mood;
  selected: number;
  onPick: (index: number) => void;
};

export default function CityScene({ positions, signs, mood, selected, onPick }: Props) {
  const sky = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLCanvasElement>(null);
  const city = useRef<City>();
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    const created = createCity({
      sky: sky.current!,
      scene: scene.current!,
      positions,
      onPick: (index) => pick.current(index),
    });
    city.current = created;
    return () => created.dispose();
  }, [positions]);

  useEffect(() => city.current?.setMood(mood), [mood, positions]);
  useEffect(() => {
    city.current?.setSelected(selected);
  }, [selected, positions]);

  // The signs array is new on every render, so compare what it says.
  const signKey = JSON.stringify(signs);
  useEffect(() => city.current?.setSigns(JSON.parse(signKey)), [signKey, positions]);

  return (
    <>
      <canvas ref={sky} className={styles.canvas} aria-hidden="true" />
      <canvas
        ref={scene}
        className={styles.canvas}
        role="img"
        aria-label="Pixel city on an island. Use the plot buttons below to choose a plot."
      />
    </>
  );
}
