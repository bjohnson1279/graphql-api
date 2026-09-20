"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const financeController_1 = require("../controllers/financeController");
const router = (0, express_1.Router)();
router.get('/report', financeController_1.getFinancialReport);
exports.default = router;
