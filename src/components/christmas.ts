/** 1 December to 6 January, every year, by the visitor's own clock. */
export function isChristmasSeason(now = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}
