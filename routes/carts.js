const express = require("express");
const mongoose = require("mongoose");
const Cart = require("../models/Cart");
const Product = require("../models/Product");
const { cartView, PRODUCT_FIELDS } = require("../utils/carts");

const router = express.Router();

const MAX_QUANTITY = 10;

function stockMessage(product) {
    return product.stock === 0 ? "Out of stock" : "Only " + product.stock + " left in stock";
}

router.get("/", async (req, res) => {
    res.json(await cartView(req.user._id));
});

router.post("/items", async (req, res) => {
    const { productId, quantity = 1 } = req.body || {};
    const qty = Number(quantity);
    if (!mongoose.isObjectIdOrHexString(productId)) {
        return res.status(400).json({ message: "Invalid productId" });
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) {
        return res.status(400).json({ message: "Quantity must be an integer between 1 and " + MAX_QUANTITY });
    }
    
    const product = await Product.findById(productId).select(PRODUCT_FIELDS);
    if (!product || !product.isActive)  return res.status(404).json({ message: "Product not found" });

    const cart = await Cart.findOne({ user: req.user._id }) || new Cart({ user: req.user._id, items: [] });
    const item = cart.items.find((item) => item.product.equals(product._id));
    const newQuantity = item ? item.quantity + qty : qty;
    if (newQuantity > product.stock) {
        return res.status(400).json({ message: stockMessage(product) });
    }
    if (newQuantity > MAX_QUANTITY) {
        return res.status(400).json({ message: "Cannot add more than " + MAX_QUANTITY + " of the same product" });
    }

    if (item) {
        item.quantity = newQuantity;
        item.priceSnapshot = product.price;
    } else {
        cart.items.push({ product: product._id, quantity: qty, priceSnapshot: product.price });
    }
    await cart.save();
    res.json(await cartView(req.user._id));
});

router.put("/items/:productId", async (req, res) => {
    const qty = Number((req.body || {}).quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) {
        return res.status(400).json({ message: "Quantity must be an integer between 1 and " + MAX_QUANTITY });
    }
    const cart = await Cart.findOne({ user: req.user._id });
    const item = cart?.items.find((item) => item.product.equals(req.params.productId));
    if (!item) return res.status(404).json({ message: "Product not found in cart" });

    if (qty === 0) {
        cart.items.pull(item._id);
    } else {
        const product = await Product.findById(item.product).select(PRODUCT_FIELDS);
        if (!product || !product.isActive) return res.status(404).json({ message: "Product not found" });
        if (qty > product.stock) return res.status(400).json({ message: stockMessage(product) });
        item.quantity = qty;
        item.priceSnapshot = product.price;
    }
    await cart.save();
    res.json(await cartView(req.user._id));
});

router.delete("/", async (req, res) => {
    await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
    res.json(await cartView(req.user._id));
});

module.exports = router;