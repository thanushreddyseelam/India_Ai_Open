export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";
export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const VALID_DIETS: readonly Diet[] = ["veg", "jain", "eggetarian", "nonveg"] as const;

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const DELIVERY_FEE_FLAT = 35;
export const FREE_DELIVERY_MIN = 499;
export const TAX_RATE = 0.05; // 5% GST on food

export const CITIES: Record<
  string,
  { name: string; lat: number; lng: number; defaultAddress: string }
> = {
  bengaluru: {
    name: "Bengaluru",
    lat: 12.96801,
    lng: 77.5871,
    defaultAddress: "Indiranagar 100ft Rd, Bengaluru 560038",
  },
  mumbai: {
    name: "Mumbai",
    lat: 19.05897,
    lng: 72.87822,
    defaultAddress: "Bandra West, Linking Rd, Mumbai 400050",
  },
  delhi: {
    name: "Delhi",
    lat: 28.62248,
    lng: 77.21457,
    defaultAddress: "Connaught Place, Block B, New Delhi 110001",
  },
  hyderabad: {
    name: "Hyderabad",
    lat: 17.38923,
    lng: 78.48036,
    defaultAddress: "Banjara Hills, Rd No 12, Hyderabad 500034",
  },
  pune: {
    name: "Pune",
    lat: 18.51159,
    lng: 73.87447,
    defaultAddress: "Koregaon Park, Lane 6, Pune 411001",
  },
  chennai: {
    name: "Chennai",
    lat: 13.06893,
    lng: 80.27467,
    defaultAddress: "T. Nagar, Usman Rd, Chennai 600017",
  },
};

export const KNOWN_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;

export const MULTI_ALLERGEN_ALIASES: Record<string, readonly string[]> = {
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
  "nut allergy": ["peanut", "tree_nut"],
  "nut allergies": ["peanut", "tree_nut"],
  "all nuts": ["peanut", "tree_nut"],
  "any nut": ["peanut", "tree_nut"],
  "any nuts": ["peanut", "tree_nut"],
};

export const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  moongphali: "peanut",
  tree_nut: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  "tree-nut": "tree_nut",
  "tree-nuts": "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  walnut: "tree_nut",
  pistachio: "tree_nut",
  kaju: "tree_nut",
  badam: "tree_nut",
  dairy: "dairy",
  "dairy products": "dairy",
  "dairy product": "dairy",
  milk: "dairy",
  "milk products": "dairy",
  "milk product": "dairy",
  lactose: "dairy",
  cheese: "dairy",
  paneer: "dairy",
  butter: "dairy",
  ghee: "dairy",
  cream: "dairy",
  curd: "dairy",
  dahi: "dairy",
  gluten: "gluten",
  wheat: "gluten",
  maida: "gluten",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  tofu: "soy",
  egg: "egg",
  eggs: "egg",
  anda: "egg",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  mussel: "shellfish",
  clam: "shellfish",
};

/**
 * Deterministic elapsed-time order simulator so orders progress cleanly
 * across PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 * even on stateless serverless deployments.
 */
export const ORDER_LIFECYCLE_STEPS: {
  status: Exclude<OrderStatus, "CANCELLED">;
  afterSeconds: number;
  label: string;
  message: string;
}[] = [
  { status: "PLACED", afterSeconds: 0, label: "Placed", message: "Order received by Twiggy." },
  {
    status: "ACCEPTED",
    afterSeconds: 10,
    label: "Accepted",
    message: "Restaurant accepted your order and assigned a kitchen slot.",
  },
  {
    status: "PREPARING",
    afterSeconds: 25,
    label: "Preparing",
    message: "Chef is freshly cooking your dishes.",
  },
  {
    status: "OUT_FOR_DELIVERY",
    afterSeconds: 45,
    label: "Out for delivery",
    message: "Delivery partner picked up your order and is on the way.",
  },
  {
    status: "DELIVERED",
    afterSeconds: 70,
    label: "Delivered",
    message: "Delivered! Enjoy your meal.",
  },
];

export const CANCELLABLE_STATUSES: readonly OrderStatus[] = ["PLACED", "ACCEPTED"] as const;

export const DEMO_PERSONAS = [
  {
    email: "arjun.veg@twiggy.demo",
    password: "TwiggyDemo@2026",
    name: "Arjun (Veg · No Peanuts)",
    diet: "veg" as Diet,
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 350,
  },
  {
    email: "meera.jain@twiggy.demo",
    password: "TwiggyDemo@2026",
    name: "Meera (Jain · No Gluten)",
    diet: "jain" as Diet,
    allergens: ["gluten"],
    city: "Mumbai",
    budget: 450,
  },
  {
    email: "kavya.egg@twiggy.demo",
    password: "TwiggyDemo@2026",
    name: "Kavya (Eggetarian · No Soy)",
    diet: "eggetarian" as Diet,
    allergens: ["soy"],
    city: "Delhi",
    budget: 400,
  },
  {
    email: "rohit.nonveg@twiggy.demo",
    password: "TwiggyDemo@2026",
    name: "Rohit (Non-Veg · No Shellfish)",
    diet: "nonveg" as Diet,
    allergens: ["shellfish"],
    city: "Chennai",
    budget: 600,
  },
];
