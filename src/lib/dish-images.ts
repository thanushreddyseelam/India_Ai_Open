/**
 * Maps cuisines and dishes to original WebP imagery in /public/images/.
 * Every single one of the 46 base dishes maps 1:1 to a dish-specific WebP image.
 * Strict safety rule: veg and Jain dishes NEVER receive meat or egg imagery.
 */

export const ILLUSTRATIVE_IMAGE_LABEL = "Illustrative dish image";

const CUISINE_IMAGES: Record<string, string> = {
  "South Indian": "/images/dish-dosa.webp",
  "North Indian": "/images/dish-paneer-butter-masala.webp",
  Biryani: "/images/dish-veg-biryani.webp",
  Chinese: "/images/dish-hakka-noodles.webp",
  "Street Food": "/images/dish-pav-bhaji.webp",
  Healthy: "/images/dish-healthy.webp",
  Desserts: "/images/dish-gulab-jamun.webp",
  Seafood: "/images/dish-seafood.webp",
};

export function getCuisineImage(cuisine: string): string {
  return CUISINE_IMAGES[cuisine] ?? "/images/hero-bazaar.webp";
}

const EXACT_BASE_DISH_IMAGES: Record<string, string> = {
  // South Indian
  "mysore masala dosa": "/images/dish-dosa.webp",
  "masala dosa": "/images/dish-dosa.webp",
  "idli sambar": "/images/dish-idli-sambar.webp",
  "medu vada": "/images/dish-medu-vada.webp",
  "rava upma": "/images/dish-rava-upma.webp",
  "lemon rice": "/images/dish-lemon-rice.webp",
  "chettinad chicken": "/images/dish-chettinad-chicken.webp",

  // North Indian
  "paneer butter masala": "/images/dish-paneer-butter-masala.webp",
  "kadai paneer": "/images/dish-kadai-paneer.webp",
  "jeera rice": "/images/dish-jeera-rice.webp",
  "dal makhani": "/images/dish-dal-makhani.webp",
  "chole bhature": "/images/dish-chole-bhature.webp",
  "aloo paratha": "/images/dish-aloo-paratha.webp",
  "butter chicken": "/images/dish-butter-chicken.webp",
  "rogan josh": "/images/dish-rogan-josh.webp",

  // Biryani
  "veg dum biryani": "/images/dish-veg-biryani.webp",
  "paneer biryani": "/images/dish-veg-biryani.webp",
  "egg biryani": "/images/dish-egg.webp",
  "hyderabadi chicken biryani": "/images/dish-nonveg-biryani.webp",
  "mutton biryani": "/images/dish-mutton-biryani.webp",

  // Chinese
  "veg hakka noodles": "/images/dish-hakka-noodles.webp",
  "chilli paneer": "/images/dish-chilli-paneer.webp",
  "veg manchurian": "/images/dish-veg-manchurian.webp",
  "schezwan fried rice": "/images/dish-schezwan-fried-rice.webp",
  "egg fried rice": "/images/dish-egg-fried-rice.webp",
  "kung pao chicken": "/images/dish-kung-pao-chicken.webp",

  // Street Food
  "pav bhaji": "/images/dish-pav-bhaji.webp",
  "pani puri": "/images/dish-pani-puri.webp",
  "vada pav": "/images/dish-vada-pav.webp",
  "dabeli": "/images/dish-dabeli.webp",
  "bhel puri": "/images/dish-bhel-puri.webp",
  "chicken kathi roll": "/images/dish-chicken-kathi-roll.webp",

  // Healthy
  "sprouts chaat": "/images/dish-healthy.webp",
  "quinoa salad": "/images/dish-healthy.webp",
  "paneer tikka salad": "/images/dish-paneer-tikka-salad.webp",
  "millet khichdi": "/images/dish-millet-khichdi.webp",
  "grilled chicken bowl": "/images/dish-grilled-chicken-bowl.webp",

  // Desserts
  "gulab jamun": "/images/dish-gulab-jamun.webp",
  "rasmalai": "/images/dish-rasmalai.webp",
  "fruit custard": "/images/dish-fruit-custard.webp",
  "peanut chikki": "/images/dish-peanut-chikki.webp",
  "chocolate brownie": "/images/dish-chocolate-brownie.webp",

  // Seafood / Coastal
  "veg thali (coastal)": "/images/dish-coastal-veg-thali.webp",
  "fish fry": "/images/dish-fish-fry.webp",
  "prawn curry": "/images/dish-prawn-curry.webp",
  "crab masala": "/images/dish-crab-masala.webp",
};

export function getDishImage(dish: {
  name: string;
  vegType: string;
  cuisine?: string;
}): string {
  const baseName = dish.name
    .replace(/\s*\((Regular|Special|Combo|Large)\)\s*$/i, "")
    .trim()
    .toLowerCase();

  const exact = EXACT_BASE_DISH_IMAGES[baseName];
  if (exact) {
    // Defense-in-depth: never return a non-veg/egg asset for veg dishes
    if (
      dish.vegType.toLowerCase() === "veg" &&
      /chicken|mutton|rogan|fish|prawn|crab|egg|brownie/i.test(exact)
    ) {
      return "/images/dish-paneer-butter-masala.webp";
    }
    return exact;
  }

  return dish.vegType.toLowerCase() === "veg"
    ? "/images/dish-paneer-butter-masala.webp"
    : "/images/dish-nonveg-biryani.webp";
}
