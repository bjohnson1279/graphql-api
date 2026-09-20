"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const technicianController_1 = require("../controllers/technicianController");
const router = (0, express_1.Router)();
router.get('/', technicianController_1.getTechnicians);
exports.default = router;
