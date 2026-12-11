const numberFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 });

export const reportNumber = (value) => numberFormat.format(Number(value ?? 0));
export const reportPkr = (value) => `PKR ${reportNumber(value)}`;
