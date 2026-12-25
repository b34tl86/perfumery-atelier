import assert from "node:assert/strict";
import { test } from "node:test";
import { namesAgree, photoPages, photoType, readPhoto } from "../src/lib/shopPhoto";

const PA = "https://shop.perfumersapprentice.com/p-10505-ambrette-seed-oil.aspx";
const PW = "https://www.perfumersworld.com/view.php?pro_id=7RB23711";

test("shops are asked in the owner's order, one page each, and other links are left alone", () => {
  const pages = photoPages(["https://bulkaroma.com/products/thymol?variant=1", PW, "https://evil.example/products/x", "", `${PA}?a=1`, "https://aromology.com/products/a", "https://aromology.com/products/b", "https://fraterworks.com/products/thymol"]);
  assert.deepEqual(pages.map((p) => p.shop), ["Fraterworks", "Aromology", "Perfumer's Apprentice", "PerfumersWorld", "Bulkaroma"]);
  assert.equal(pages[1].page, "https://aromology.com/products/a");
  assert.equal(pages[2].page, PA);
});

test("each kind of shop gives its own product's photo", () => {
  const shopify = readPhoto("Fraterworks", "https://fraterworks.com/products/thymol", JSON.stringify({ title: "Thymol Crystals", featured_image: "//cdn.shopify.com/s/t.jpg?v=1" }));
  assert.deepEqual(shopify, { title: "Thymol Crystals", image: "https://cdn.shopify.com/s/t.jpg?v=1&width=400" });
  assert.equal(readPhoto("Bulkaroma", "https://bulkaroma.com/products/x", JSON.stringify({ title: "X", featured_image: null })).image, null);
  const pa = readPhoto("Perfumer's Apprentice", PA, '<title>Perfumers Apprentice - Ambrette Seed Oil **</title><img src="/images/product/medium/99.jpg"><img src="/images/product/medium/10505.jpg">');
  assert.deepEqual(pa, { title: "Ambrette Seed Oil", image: "https://shop.perfumersapprentice.com/images/product/medium/10505.jpg" });
  assert.equal(readPhoto("Perfumer's Apprentice", PA, '<img src="/images/product/medium/99.jpg">').image, null, "another product's picture");
  const pw = readPhoto("PerfumersWorld", PW, '<title>Rhodinol Ex-Natural | PerfumersWorld</title><meta property="og:image" content="logo.png"><img itemprop="image" src="images/product/Rhodinol Ex-Natural.jpg">');
  assert.deepEqual(pw, { title: "Rhodinol Ex-Natural", image: "https://www.perfumersworld.com/images/product/Rhodinol%20Ex-Natural.jpg" });
});

test("a photo is judged by its bytes, and a different name is noticed", () => {
  assert.equal(photoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(photoType(new TextEncoder().encode("RIFF1234WEBPVP8 ")), "image/webp");
  assert.equal(photoType(new TextEncoder().encode("<svg onload=x>")), null);
  assert.ok(namesAgree("Thymol", "Thymol Crystals"));
  assert.ok(!namesAgree("Rose Oil", "Lavender Oil"));
});
