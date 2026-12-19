/** Metres lost where two runs meet: both cabinets would stand in the same corner. */
export const CORNER_DEDUCTION = 0.6;
/** An island is worked on from both sides. */
export const ISLAND_FACTOR = 1.3;
/** Share of the price that stays without wall cabinets. */
const BASE_ONLY_FACTOR = 0.62;
const MIN_RUN = 0.6;

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

/**
 * Rough price of a kitchen, in million toman. Pure: it depends only on its arguments.
 * The range is wider upwards, because extras are more common than savings.
 */
export function estimatePrice({ layout, tier, lengths, withUpper, withWorktop }, site) {
  const island = layout.hasIsland ? lengths.at(-1) : 0;
  const walls = sum(lengths) - island;
  const cornerDeduction = layout.corners * CORNER_DEDUCTION;

  const billedMetres = Math.max(MIN_RUN, walls - cornerDeduction) + island * ISLAND_FACTOR;
  const pricePerMetre = tier.price * (withUpper ? 1 : BASE_ONLY_FACTOR);
  const cabinetsPrice = billedMetres * pricePerMetre;

  const worktopMetres = walls - cornerDeduction + island;
  const worktopPrice = withWorktop ? worktopMetres * site.worktopPerMetre : 0;

  const total = cabinetsPrice + worktopPrice;
  return {
    walls,
    island,
    cornerDeduction,
    billedMetres,
    pricePerMetre,
    cabinetsPrice,
    worktopMetres,
    worktopPrice,
    min: Math.round(total * 0.9),
    max: Math.round(total * 1.12),
  };
}
