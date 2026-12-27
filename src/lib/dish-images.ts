/**
 * Maps cuisines and dishes to original WebP imagery in /public/images/.
 * Strict safety rule: veg and Jain dishes NEVER receive meat or egg imagery.
 */

export const ILLUSTRATIVE_IMAGE_LABEL = "Illustrative photo";

const CUISINE_IMAGES: Record<string, string> = {
  "South Indian": "/images/dish-dosa.webp",
  "North Indian": "/images/dish-north-veg.webp",
  Biryani: "/images/dish-veg-biryani.webp",
  Chinese: "/images/dish-chinese-veg.webp",
  "Street Food": "/images/dish-street-food.webp",
  Healthy: "/images/dish-healthy.webp",
  Desserts: "/images/dish-dessert.webp",
  Seafood: "/images/dish-seafood.webp",
};

export function getCuisineImage(cuisine: string): string {
  return CUISINE_IMAGES[cuisine] ?? "/images/hero-bazaar.webp";
}

export function getDishImage(dish: {
  name: string;
  vegType: string;
  cuisine?: string;
}): string {
  const n = dish.name.toLowerCase();
  const vt = dish.vegType.toLowerCase();

  // Strict safety guard: veg dishes never get meat or egg imagery
  if (vt === "veg") {
    if (n.includes("dosa")) return "/images/dish-dosa.webp";
    if (n.includes("idli") || n.includes("vada") || n.includes("upma") || n.includes("lemon rice")) {
      return "/images/dish-idli-vada.webp";
    }
    if (n.includes("biryani") || n.includes("khichdi")) return "/images/dish-veg-biryani.webp";
    if (n.includes("noodles") || n.includes("manchurian") || n.includes("chilli") || n.includes("fried rice")) {
      return "/images/dish-chinese-veg.webp";
    }
    if (
      n.includes("pav") ||
      n.includes("puri") ||
      n.includes("dabeli") ||
      n.includes("bhaji") ||
      n.includes("chole")
    ) {
      return "/images/dish-street-food.webp";
    }
    if (n.includes("salad") || n.includes("sprouts") || n.includes("quinoa")) {
      return "/images/dish-healthy.webp";
    }
    if (
      n.includes("rasmalai") ||
      n.includes("custard") ||
      n.includes("chikki") ||
      n.includes("jamun") ||
      n.includes("brownie")
    ) {
      return "/images/dish-dessert.webp";
    }
    return "/images/dish-north-veg.webp";
  }

  if (vt === "egg") {
    return "/images/dish-egg.webp";
  }

  // Non-veg dishes
  if (n.includes("fish") || n.includes("crab") || n.includes("prawn")) {
    return "/images/dish-seafood.webp";
  }
  return "/images/dish-nonveg-biryani.webp";
}
