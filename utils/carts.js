const Cart = require("../models/Cart");
const Product = require("../models/Product");

const PRODUCT_FIELDS = "title price stock image isActive";

function toCents(price) {
    return Math.round(Number(price) * 100);
}

async function cartView(userId) {
    const cart = await Cart.findOne({ user: userId });
    const saved = cart ? cart.items : [];

    const products = await Product.find({ _id: { $in: saved.map((item) => item.product) } }).select(PRODUCT_FIELDS);
    const byId = new Map(products.map((product) => [product._id.toString(), product]));

    let totalCents = 0;
    let count = 0;
    let canCheckout = saved.length > 0;

    const items = saved.map((item) => {
        const product = byId.get(item.product.toString());
        
        let problem = null;
        if (!product || !product.isActive) problem = "Product is no longer available";
        else if (product.stock < item.quantity) problem = "Only " + product.stock + " left in stock";
        else if (product.stock === 0) problem = "Out of stock";

        if (problem) canCheckout = false;

        const price = product ? product.price : item.priceSnapshot;
        const lineCents = toCents(price) * item.quantity;
        totalCents += lineCents;
        count += item.quantity;

        return {
            productId: String(item.product),
            title: product ? product.title : "Unknown Product",
            image: product?.images?.[0]?.url || null,
            price,
            addedPrice: item.priceSnapshot,
            priceChanged: toCents(price) !== toCents(item.priceSnapshot),
            quantity: item.quantity,
            lineTotal: lineCents / 100,
            problem,
        };
    });

    return {
        items,
        total: totalCents / 100,
        count,
        canCheckout,
    };
}

module.exports = { PRODUCT_FIELDS, toCents,cartView };