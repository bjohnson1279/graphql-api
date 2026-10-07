"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTechnicians = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const getTechnicians = async (req, res) => {
    try {
        const techs = await prisma.technician.findMany({
            include: { user: true }
        });
        res.json(techs);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
exports.getTechnicians = getTechnicians;
