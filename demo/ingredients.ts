export function ingredients(n: number) {
  const rice = n % 2 ? (n > 1 ? Math.floor(n / 2) : "") + "½" : String(n / 2);
  return [
    rice + (n <= 2 ? " cup" : " cups") + " rice",
    n + (n === 1 ? " cup" : " cups") + " broth",
    n + " chicken thigh" + (n === 1 ? "" : "s"),
  ];
}
