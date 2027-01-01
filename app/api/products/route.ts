import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getValue, setValue } from "@/lib/redis";
import { parseProducts, readJson, ValidationError } from "@/lib/validation";
import { products as defaultProducts, Product } from "@/data/products";

const PRODUCTS_KEY = "keifi-products";

export async function GET() {
  try {
    const products = await getValue<Product[]>(PRODUCTS_KEY);
    
    if (!products) {
      await setValue(PRODUCTS_KEY, defaultProducts);
      return NextResponse.json(defaultProducts);
    }
    
    return NextResponse.json(products);
  } catch {
    return NextResponse.json(defaultProducts);
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const products = parseProducts(await readJson(request));
    await setValue(PRODUCTS_KEY, products);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to save products" },
      { status: 500 }
    );
  }
}
