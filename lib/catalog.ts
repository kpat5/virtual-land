/** Every kind of plot, in the order contracts/PixelCity.sol numbers them. */
export const KINDS = [
  { name: "City Park", about: "Trees, a pond and a bench in the sun." },
  { name: "Water Park", about: "Two slides and a wave pool." },
  { name: "City Bank", about: "Marble columns and a very safe vault." },
  { name: "Canal Homes", about: "Five narrow houses in a row." },
  { name: "Corner Market", about: "Fresh fruit under a striped awning." },
  { name: "Starlight Cinema", about: "Late shows every night." },
  { name: "Clock Tower", about: "Always on time, on all four sides." },
  { name: "Fun Fair", about: "A Ferris wheel and two circus tents." },
  { name: "Stadium", about: "Floodlights, full stands and a green pitch." },
  { name: "Sky Offices", about: "Twin glass towers with a helipad." },
  { name: "Burj Khalifa", about: "The tallest tower in the city, from Dubai." },
  { name: "Eiffel Tower", about: "The iron lady of Paris." },
  { name: "Taj Mahal", about: "White marble and four minarets, from Agra." },
  { name: "Great Pyramid", about: "A wonder of the ancient world, from Giza." },
  { name: "Tower of Pisa", about: "Yes, it is meant to lean." },
  { name: "Statue of Liberty", about: "New York's torch bearer." },
];

const FIRST_LANDMARK = 10;
export const isLandmark = (kind: number) => kind >= FIRST_LANDMARK;

/** The distance between two neighbouring plots. */
export const CELL = 8;

/** Plots fill a square spiral, so the city grows evenly around plot 0. */
export function cellOf(id: number): { x: number; z: number } {
  if (!id) return { x: 0, z: 0 };
  const ring = Math.ceil((Math.sqrt(id + 1) - 1) / 2);
  const side = ring * 2;
  const step = id - (side - 1) ** 2;
  const along = (step % side) + 1 - ring;
  const [x, z] = [
    [ring, along],
    [-along, ring],
    [-ring, -along],
    [along, -ring],
  ][Math.floor(step / side)];
  return { x: x * CELL, z: z * CELL };
}
