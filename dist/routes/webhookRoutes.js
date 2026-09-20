"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const stripeService_1 = require("../services/stripeService");
const router = (0, express_1.Router)();
router.post('/stripe', (req, res) => {
    const sig = req.headers['stripe-signature'];
    if (!sig) {
        return res.status(400).send('Webhook Error: Missing signature');
    }
    let event;
    try {
        event = stripeService_1.stripeService.constructEvent(req.body, sig);
    }
    catch (err) {
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    if (event.type === 'payment_intent.succeeded') {
        // Handle successful payment
    }
    else if (event.type === 'payment_intent.payment_failed') {
        // Handle failed payment
    }
    res.json({ received: true });
});
exports.default = router;
