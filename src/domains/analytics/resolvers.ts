import { PrismaClient } from '@prisma/client';
import { PestRiskService } from './pestRiskService';
import { ClimateService } from './ClimateService';

const prisma = new PrismaClient();

export const analyticsResolvers = {
  Query: {
    analyticsDashboard: async () => {
      const contracts = await prisma.serviceContract.findMany({
        where: { status: 'active' }
      });
      
      let mrr = 0;
      contracts.forEach(c => {
        const amt = Number(c.recurringAmount || 0);
        switch(c.cadence) {
          case 'MONTHLY': mrr += amt; break;
          case 'QUARTERLY': mrr += (amt / 3); break;
          case 'SEMI_ANNUALLY': mrr += (amt / 6); break;
          case 'ANNUALLY': mrr += (amt / 12); break;
          case 'BI_MONTHLY': mrr += (amt / 2); break;
        }
      });

      const commissions = await prisma.commission.findMany({
        include: { salesRep: true }
      });
      const totalCommissions = commissions.reduce((sum, c) => sum + Number(c.amount), 0);

      const invoices = await prisma.invoice.findMany();
      const totalRevenue = invoices.filter(i => i.status === 'paid' || i.status === 'PAID').reduce((sum, i) => sum + Number(i.totalAmount), 0);
      
      const completedJobs = await prisma.job.findMany({
        where: { status: 'completed' },
        include: { technician: { include: { user: true } } }
      });
      
      const techLeaderboard: Record<string, {name: string, count: number}> = {};
      completedJobs.forEach((job: any) => {
        if (job.technician && job.technician.user) {
          const id = job.technician.id;
          if (!techLeaderboard[id]) techLeaderboard[id] = { name: job.technician.user.email, count: 0 };
          techLeaderboard[id].count += 1;
        }
      });

      const salesLeaderboard: Record<string, {name: string, revenue: number}> = {};
      commissions.forEach(c => {
        if (c.salesRep) {
          const id = c.salesRepId;
          if (!salesLeaderboard[id]) salesLeaderboard[id] = { name: c.salesRep.email, revenue: 0 };
          salesLeaderboard[id].revenue += Number(c.amount);
        }
      });

      return {
        mrr,
        arr: mrr * 12,
        totalCommissions,
        totalRevenue,
        activeContractsCount: contracts.length,
        techLeaderboard: Object.values(techLeaderboard).sort((a, b) => b.count - a.count).slice(0, 5),
        salesLeaderboard: Object.values(salesLeaderboard).sort((a, b) => b.revenue - a.revenue).slice(0, 5)
      };
    },

    propertyPestRisk: async (_: any, args: { propertyId: string }, context: any) => {
      const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      return await PestRiskService.calculatePropertyRisk(args.propertyId, tenantId);
    },

    pestRiskHeatmap: async (_: any, __: any, context: any) => {
      const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      return await PestRiskService.getHeatmapData(tenantId);
    },

    pestRiskClimate: async (_: any, args: { lat?: number; lng?: number }) => {
      const lat = args.lat !== undefined ? args.lat : 39.7817;
      const lng = args.lng !== undefined ? args.lng : -89.6501;
      return await ClimateService.getClimateData(lat, lng);
    },
    
    laborCostAnalytics: async () => {
      const jobs = await prisma.job.findMany({
        where: { status: 'completed', onSiteTimeMinutes: { not: null } },
        include: { technician: { include: { user: true } } }
      });

      const laborAnalytics: Record<string, { technician: string, totalOnSiteMinutes: number, totalDriveMinutes: number, jobsCount: number }> = {};
      
      jobs.forEach((job: any) => {
        if (job.technician && job.technician.user) {
          const id = job.technician.id;
          if (!laborAnalytics[id]) {
             laborAnalytics[id] = { technician: job.technician.user.email, totalOnSiteMinutes: 0, totalDriveMinutes: 0, jobsCount: 0 };
          }
          laborAnalytics[id].totalOnSiteMinutes += job.onSiteTimeMinutes || 0;
          laborAnalytics[id].totalDriveMinutes += job.driveTimeMinutes || 0;
          laborAnalytics[id].jobsCount += 1;
        }
      });

      return Object.values(laborAnalytics);
    },

    generateReportUrl: async (_: any, args: { type: string, format: string }, context: any) => {
      const { type, format } = args;
      const validTypes = ['revenue', 'productivity', 'chemicals'];
      const validFormats = ['csv', 'pdf'];
      
      if (!validTypes.includes(type)) {
        throw new Error('Invalid report type. Supported types: ' + validTypes.join(', '));
      }
      if (!validFormats.includes(format)) {
        throw new Error('Invalid report format. Supported formats: ' + validFormats.join(', '));
      }

      // Return a URL pointing to the REST endpoint
      const baseUrl = process.env.API_BASE_URL || 'http://localhost:8000';
      return `${baseUrl}/api/analytics/reports/export?type=${type}&format=${format}`;
    }
  },

  Mutation: {
    recalculatePestRisks: async (_: any, __: any, context: any) => {
      const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      const records = await PestRiskService.getHeatmapData(tenantId);
      return {
        success: true,
        count: records.length,
        records
      };
    }
  }
};

