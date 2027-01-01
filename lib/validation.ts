import type { Product, ProductBrand, ProductCategory } from "@/data/products";

export type SiteSettings = {
  whatsappPhone: string;
  googleFormUrl: string;
};

export class ValidationError extends Error {}

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_PRODUCTS = 2000;
const IMAGE_HOST = "cpapi.keifeipharma.com";
const BRANDS: ProductBrand[] = ["KEIFI", "SYROCS"];
const CATEGORIES: ProductCategory[] = [
  "INJECTABLES",
  "PEPTIDES",
  "ORALS",
  "SARMS",
];

const asRecord = (value: unknown, label: string): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ValidationError(`${label} is invalid`);
  }
  return value as Record<string, unknown>;
};

const asText = (value: unknown, label: string, max: number): string => {
  if (typeof value !== "string" || value.length > max) {
    throw new ValidationError(
      `${label} must be text of at most ${max} characters`,
    );
  }
  return value;
};

const asHttpsUrl = (value: unknown, label: string): URL => {
  const text = asText(value, label, 2048);
  const url = URL.canParse(text) ? new URL(text) : null;
  if (url?.protocol !== "https:") {
    throw new ValidationError(`${label} must be an https URL`);
  }
  return url;
};

const asImageUrl = (value: unknown, label: string): string | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const url = asHttpsUrl(value, label);
  if (url.host !== IMAGE_HOST) {
    throw new ValidationError(`${label} must be hosted on ${IMAGE_HOST}`);
  }
  return url.href;
};

const parseProduct = (value: unknown, index: number): Product => {
  const item = asRecord(value, `Product ${index + 1}`);
  const name = asText(item.name, `Product ${index + 1} name`, 200);
  const label = `"${name}"`;
  const id = asText(item.id, `${label} id`, 64);
  const brand = (item.brand ?? "KEIFI") as ProductBrand;
  const category = item.category as ProductCategory;
  const price = item.price;

  if (!/^[\w-]+$/.test(id)) {
    throw new ValidationError(`${label} id is invalid`);
  }
  if (!BRANDS.includes(brand)) {
    throw new ValidationError(`${label} brand is invalid`);
  }
  if (!CATEGORIES.includes(category)) {
    throw new ValidationError(`${label} category is invalid`);
  }
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw new ValidationError(`${label} price is invalid`);
  }
  if (typeof item.isAvailable !== "boolean") {
    throw new ValidationError(`${label} availability is invalid`);
  }

  return {
    id,
    name,
    brand,
    category,
    chemicalName: asText(item.chemicalName, `${label} chemical name`, 500),
    description: asText(item.description, `${label} description`, 5000),
    strength: asText(item.strength, `${label} strength`, 200),
    quantity: asText(item.quantity, `${label} quantity`, 200),
    price,
    priceDisplay: asText(item.priceDisplay, `${label} price display`, 100),
    imageUrl: asImageUrl(item.imageUrl, `${label} image URL`),
    isAvailable: item.isAvailable,
    whatsappMessage: asText(
      item.whatsappMessage,
      `${label} WhatsApp message`,
      1000,
    ),
  };
};

export function parseProducts(value: unknown): Product[] {
  if (!Array.isArray(value) || value.length > MAX_PRODUCTS) {
    throw new ValidationError("Product list is invalid");
  }
  const products = value.map(parseProduct);
  if (new Set(products.map((p) => p.id)).size !== products.length) {
    throw new ValidationError("Product ids must be unique");
  }
  return products;
}

export function parseSettings(value: unknown): SiteSettings {
  const item = asRecord(value, "Settings");
  const whatsappPhone = asText(item.whatsappPhone, "WhatsApp number", 15);
  if (!/^\d{6,15}$/.test(whatsappPhone)) {
    throw new ValidationError("WhatsApp number must be 6 to 15 digits");
  }
  return {
    whatsappPhone,
    googleFormUrl: item.googleFormUrl
      ? asHttpsUrl(item.googleFormUrl, "Google Form URL").href
      : "",
  };
}

export async function readJson(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<unknown> {
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ValidationError("Request is too large");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ValidationError("Request is not valid JSON");
  }
}
