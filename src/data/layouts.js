/**
 * Kitchen plans of the calculator. `lengths` are the starting wall lengths in metres,
 * `corners` is how many times two runs meet.
 */
export const LAYOUTS = [
  { id: 'I', name: 'خطی', corners: 0, lengths: [3.2] },
  { id: 'L', name: 'ال', corners: 1, lengths: [3.2, 2.4] },
  { id: 'U', name: 'یو', corners: 2, lengths: [2.4, 3, 2.4] },
  // The last length is the island, which stands free.
  { id: 'G', name: 'جزیره‌دار', corners: 1, hasIsland: true, lengths: [3.4, 2.4, 1.8] },
];

export const findLayout = (id) => LAYOUTS.find((layout) => layout.id === id);
