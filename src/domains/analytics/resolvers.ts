import { dashboardSummary } from './dashboardService';
import { PrismaClient } from '../../shared/database';
import { PestRiskService } from './pestRiskService';
import { ClimateService } from './ClimateService';

const prisma = new PrismaClient();

export const analyticsResolvers = {
  Query: {
    analyticsDashboard: async (_:any, __:any, context:any) => dashboardSummary(context?.authorization),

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

