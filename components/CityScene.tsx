import { useEffect, useRef } from "react";
import { City, CityPlot, createCity, Mood } from "../lib/city";
import styles from "../styles/City.module.css";

type Props = {
  plots: CityPlot[];
  mood: Mood;
  selected: number;
  onPick: (index: number) => void;
};

export default function CityScene({ plots, mood, selected, onPick }: Props) {
  const sky = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLCanvasElement>(null);
  const city = useRef<City>();
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    const created = createCity({
      sky: sky.current!,
      scene: scene.current!,
      onPick: (index) => pick.current(index),
    });
    city.current = created;
    return () => created.dispose();
  }, []);

  useEffect(() => city.current?.setMood(mood), [mood]);
  useEffect(() => city.current?.setSelected(selected), [selected]);

  // The plots array is new on every render, so compare what it says.
  const key = JSON.stringify(plots);
  useEffect(() => city.current?.setPlots(JSON.parse(key)), [key]);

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
