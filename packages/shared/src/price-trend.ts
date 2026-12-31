/**
 * What homes in a place have cost, month by month (phase1596): the line a
 * finger is drawn along in Explore's Price section, on a community's page, a
 * city's and a metro area's. Kept in `home_prices`, sent with the page.
 */
export interface PriceLine {
  /** "ZIP 30005", "Alpharetta", "Greater Atlanta", "U.S." */
  name: string;
  /** The month of the first price: "2012-12". One follows for every month after it. */
  from: string;
  /** Thousands of dollars. */
  k: number[];
  /** A community's own line: how many homes each price is the middle of. */
  sold?: number[];
}

/** Every line of one place ends in the same month. */
export interface PriceTrend {
  /** What sold in the community itself; absent where too few did. */
  own?: PriceLine;
  /** Its ZIP's, or its city's; a city's own; a metro area's own. */
  area?: PriceLine;
  /** The larger place, for how the two have moved beside each other. */
  base?: PriceLine;
}
