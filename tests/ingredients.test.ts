import { expect, test } from "vitest";
import { ingredients } from "../demo/ingredients.js";

test("kitchen scales whole and half cups for the confirmed servings", () => {
  expect(ingredients(1)).toEqual(["½ cup rice", "1 cup broth", "1 chicken thigh"]);
  expect(ingredients(2)).toEqual(["1 cup rice", "2 cups broth", "2 chicken thighs"]);
  expect(ingredients(7)[0]).toBe("3½ cups rice");
});
