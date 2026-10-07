"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchResolvers = void 0;
const client_1 = require("@prisma/client");
const eventBus_1 = require("../comms/eventBus");
const prisma = new client_1.PrismaClient();
function getDistance(lat1, lon1, lat2, lon2) {
    const R = 3958.8; // Radius of the earth in miles
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}
function geocodeProperty(property) {
    const len = property?.address?.length || 10;
    return {
        lat: 34.0522 + (len * 0.01),
        lng: -118.2437 - (len * 0.01)
    };
}
exports.dispatchResolvers = {
    Mutation: {
        optimizeRoute: async (_, { jobIds, startLat, startLng }) => {
            const jobs = await prisma.job.findMany({
                where: { id: { in: jobIds } },
                include: { property: true }
            });
            if (!startLat || !startLng) {
                return jobs;
            }
            let currentLocation = { lat: startLat, lng: startLng };
            let unvisited = [...jobs];
            let route = [];
            while (unvisited.length > 0) {
                let nearestIdx = 0;
                let minDistance = Infinity;
                for (let i = 0; i < unvisited.length; i++) {
                    const propCoords = geocodeProperty(unvisited[i].property);
                    const dist = getDistance(currentLocation.lat, currentLocation.lng, propCoords.lat, propCoords.lng);
                    if (dist < minDistance) {
                        minDistance = dist;
                        nearestIdx = i;
                    }
                }
                const nextJob = unvisited[nearestIdx];
                route.push(nextJob);
                const nextCoords = geocodeProperty(nextJob.property);
                currentLocation = { lat: nextCoords.lat, lng: nextCoords.lng };
                unvisited.splice(nearestIdx, 1);
            }
            return route;
        },
        emergencyDispatch: async (_, { propertyId, jobId }) => {
            const property = await prisma.property.findUnique({
                where: { id: propertyId }
            });
            if (!property) {
                throw new Error('Property not found');
            }
            const propCoords = geocodeProperty(property);
            const technicians = await prisma.technician.findMany({
                where: { status: 'available' },
                include: { user: true }
            });
            let nearestTech = null;
            let minDistance = Infinity;
            for (const tech of technicians) {
                if (tech.currentLocationLat && tech.currentLocationLng) {
                    const dist = getDistance(propCoords.lat, propCoords.lng, tech.currentLocationLat.toNumber(), tech.currentLocationLng.toNumber());
                    if (dist < minDistance) {
                        minDistance = dist;
                        nearestTech = tech;
                    }
                }
            }
            if (!nearestTech) {
                throw new Error('No available technicians found nearby');
            }
            const updatedJob = await prisma.job.update({
                where: { id: jobId },
                data: {
                    technicianId: nearestTech.id,
                    status: 'scheduled'
                }
            });
            eventBus_1.eventBus.broadcast('job_assigned', updatedJob);
            return {
                message: `Emergency dispatch assigned to ${nearestTech.user.firstName} ${nearestTech.user.lastName}`,
                technician: nearestTech,
                job: updatedJob,
                distance: minDistance
            };
        }
    }
};
