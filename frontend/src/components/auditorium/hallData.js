export function adaptHallGrid(hall, records, metadata) {
  const { totalRows: rows, totalCols: columns } = hall;
  const { rowOrigin, columnOrigin, aisles } = metadata;
  if (![rows, columns].every((size) => Number.isInteger(size) && size > 0)) {
    throw new Error('Invalid auditorium dimensions');
  }

  function gridPosition({ gridRow, gridCol }) {
    const row = gridRow - rowOrigin;
    const column = gridCol - columnOrigin;
    if (!Number.isInteger(row) || !Number.isInteger(column) || row < 0 || row >= rows || column < 0 || column >= columns) {
      throw new Error('Auditorium cell is outside the hall grid');
    }
    return { row, column };
  }

  return {
    rows,
    columns,
    aisles: aisles.map(gridPosition),
    chairs: records.filter((seat) => !seat.isAisle).map((seat) => ({
      ...gridPosition(seat),
      id: seat.id,
      rowLabel: seat.rowLabel,
      seatNumber: seat.seatNumber,
      category: seat.category.slug,
      categoryName: seat.category.name,
      price: seat.price,
    })).sort((a, b) => a.row - b.row || a.column - b.column),
  };
}
