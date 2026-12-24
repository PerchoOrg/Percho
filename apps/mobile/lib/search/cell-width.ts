/**
 * How wide a cell of the finder's grid is, on a screen whose points are not
 * whole pixels.
 *
 * A row of `columns` cells with `gap` between them fills `rowWidth` exactly
 * when each is `(rowWidth − gaps) / columns`. On Android a point is 2.625 or
 * 2.75 pixels, the row's own width is a long fraction, and that division
 * comes back a hair over: the cells and their gaps add up to more than the
 * row, the last one wraps, and two to a row became one, three became two.
 *
 * So the cell is cut down to a whole pixel. What is left over, under a pixel
 * a cell, is at the row's right edge.
 */
export function cellWidth(
	rowWidth: number,
	columns: number,
	gap: number,
	pixelRatio: number,
): number {
	const exact = (rowWidth - gap * (columns - 1)) / columns;
	return Math.floor(exact * pixelRatio) / pixelRatio;
}
