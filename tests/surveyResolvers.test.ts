const mockPrisma = {
  survey: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  surveyResponse: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
};

jest.mock('@prisma/client', () => {
  return {
    PrismaClient: jest.fn(() => mockPrisma),
  };
});

import { surveyResolvers } from '../src/domains/crm/surveyResolvers';

describe('surveyResolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Query', () => {
    describe('surveys', () => {
      it('should return a list of surveys with response and customer included', async () => {
        const mockSurveys = [
          {
            id: 'survey-1',
            tenantId: 'tenant-1',
            customerId: 'customer-1',
            jobId: 'job-1',
            technicianId: 'tech-1',
            status: 'sent',
            sentAt: new Date('2026-10-01T10:00:00Z'),
            expiresAt: new Date('2026-10-08T10:00:00Z'),
            response: null,
            customer: { id: 'customer-1', name: 'John Doe' },
          },
          {
            id: 'survey-2',
            tenantId: 'tenant-1',
            customerId: 'customer-2',
            jobId: 'job-2',
            technicianId: 'tech-2',
            status: 'completed',
            sentAt: new Date('2026-09-30T10:00:00Z'),
            expiresAt: new Date('2026-10-07T10:00:00Z'),
            response: { id: 'resp-2', npsScore: 10, comments: 'Superb work!' },
            customer: { id: 'customer-2', name: 'Jane Smith' },
          },
        ];

        mockPrisma.survey.findMany.mockResolvedValue(mockSurveys);

        const result = await (surveyResolvers.Query as any).surveys();

        expect(result).toEqual(mockSurveys);
        expect(mockPrisma.survey.findMany).toHaveBeenCalledTimes(1);
        expect(mockPrisma.survey.findMany).toHaveBeenCalledWith({
          include: { response: true, customer: true },
          orderBy: { sentAt: 'desc' },
          take: 100,
        });
      });

      it('should return empty list when no surveys exist', async () => {
        mockPrisma.survey.findMany.mockResolvedValue([]);

        const result = await (surveyResolvers.Query as any).surveys();

        expect(result).toEqual([]);
        expect(mockPrisma.survey.findMany).toHaveBeenCalledTimes(1);
      });

      it('should propagate database error when findMany fails', async () => {
        mockPrisma.survey.findMany.mockRejectedValue(new Error('DB connection error'));

        await expect((surveyResolvers.Query as any).surveys()).rejects.toThrow('DB connection error');
      });
    });

    describe('npsDashboard', () => {
      it('should calculate NPS score and distribution metrics from survey responses', async () => {
        const mockResponses = [
          { npsScore: 10 },
          { npsScore: 9 },
          { npsScore: 8 },
          { npsScore: 7 },
          { npsScore: 6 },
          { npsScore: 4 },
        ];

        mockPrisma.surveyResponse.findMany.mockResolvedValue(mockResponses);

        const result = await (surveyResolvers.Query as any).npsDashboard();

        // 6 total: 2 promoters (10, 9), 2 passives (8, 7), 2 detractors (6, 4)
        // NPS = Math.round(((2 - 2) / 6) * 100) = 0
        // Avg = (10 + 9 + 8 + 7 + 6 + 4) / 6 = 44 / 6 = 7.333... -> 7.3
        expect(result).toEqual({
          npsScore: 0,
          avgScore: 7.3,
          total: 6,
          promoters: 2,
          passives: 2,
          detractors: 2,
        });

        expect(mockPrisma.surveyResponse.findMany).toHaveBeenCalledWith({
          where: { npsScore: { not: null } },
        });
      });

      it('should return default zero metrics when no responses exist', async () => {
        mockPrisma.surveyResponse.findMany.mockResolvedValue([]);

        const result = await (surveyResolvers.Query as any).npsDashboard();

        expect(result).toEqual({
          npsScore: 0,
          avgScore: 0,
          total: 0,
          promoters: 0,
          passives: 0,
          detractors: 0,
        });
      });

      it('should return 100 NPS when all respondents are promoters', async () => {
        const mockResponses = [
          { npsScore: 10 },
          { npsScore: 9 },
          { npsScore: 10 },
        ];

        mockPrisma.surveyResponse.findMany.mockResolvedValue(mockResponses);

        const result = await (surveyResolvers.Query as any).npsDashboard();

        // 3 total, 3 promoters, 0 passives, 0 detractors
        // NPS = Math.round(((3 - 0) / 3) * 100) = 100
        // Avg = (10 + 9 + 10) / 3 = 29 / 3 = 9.666... -> 9.7
        expect(result).toEqual({
          npsScore: 100,
          avgScore: 9.7,
          total: 3,
          promoters: 3,
          passives: 0,
          detractors: 0,
        });
      });

      it('should return -100 NPS when all respondents are detractors', async () => {
        const mockResponses = [
          { npsScore: 3 },
          { npsScore: 5 },
        ];

        mockPrisma.surveyResponse.findMany.mockResolvedValue(mockResponses);

        const result = await (surveyResolvers.Query as any).npsDashboard();

        // 2 total, 0 promoters, 0 passives, 2 detractors
        // NPS = Math.round(((0 - 2) / 2) * 100) = -100
        // Avg = 4.0
        expect(result).toEqual({
          npsScore: -100,
          avgScore: 4,
          total: 2,
          promoters: 0,
          passives: 0,
          detractors: 2,
        });
      });

      it('should propagate database error when response query fails', async () => {
        mockPrisma.surveyResponse.findMany.mockRejectedValue(new Error('Query timeout'));

        await expect((surveyResolvers.Query as any).npsDashboard()).rejects.toThrow('Query timeout');
      });
    });
  });

  describe('Mutation', () => {
    describe('createSurvey', () => {
      it('should create a survey with provided fields and 7-day expiration', async () => {
        const createdSurvey = {
          id: 'survey-100',
          tenantId: 'tenant-uuid-1',
          customerId: 'cust-uuid-1',
          jobId: 'job-uuid-1',
          technicianId: 'tech-uuid-1',
          status: 'sent',
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        };

        mockPrisma.survey.create.mockResolvedValue(createdSurvey);

        const args = {
          tenantId: 'tenant-uuid-1',
          customerId: 'cust-uuid-1',
          jobId: 'job-uuid-1',
          technicianId: 'tech-uuid-1',
        };

        const result = await (surveyResolvers.Mutation as any).createSurvey({}, args);

        expect(result).toEqual(createdSurvey);
        expect(mockPrisma.survey.create).toHaveBeenCalledTimes(1);
        expect(mockPrisma.survey.create).toHaveBeenCalledWith({
          data: {
            tenantId: 'tenant-uuid-1',
            customerId: 'cust-uuid-1',
            jobId: 'job-uuid-1',
            technicianId: 'tech-uuid-1',
            status: 'sent',
            expiresAt: expect.any(Date),
          },
        });

        // Verify expiration is ~7 days ahead
        const callArg = mockPrisma.survey.create.mock.calls[0][0];
        const diffMs = callArg.data.expiresAt.getTime() - Date.now();
        const diffDays = diffMs / (24 * 60 * 60 * 1000);
        expect(diffDays).toBeGreaterThan(6.9);
        expect(diffDays).toBeLessThan(7.1);
      });

      it('should create a survey with null jobId and technicianId when omitted', async () => {
        const createdSurvey = {
          id: 'survey-101',
          tenantId: 'tenant-uuid-2',
          customerId: 'cust-uuid-2',
          jobId: null,
          technicianId: null,
          status: 'sent',
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        };

        mockPrisma.survey.create.mockResolvedValue(createdSurvey);

        const args = {
          tenantId: 'tenant-uuid-2',
          customerId: 'cust-uuid-2',
        };

        const result = await (surveyResolvers.Mutation as any).createSurvey({}, args);

        expect(result).toEqual(createdSurvey);
        expect(mockPrisma.survey.create).toHaveBeenCalledWith({
          data: {
            tenantId: 'tenant-uuid-2',
            customerId: 'cust-uuid-2',
            jobId: null,
            technicianId: null,
            status: 'sent',
            expiresAt: expect.any(Date),
          },
        });
      });

      it('should propagate database error when survey create fails', async () => {
        mockPrisma.survey.create.mockRejectedValue(new Error('Insert constraint violation'));

        await expect(
          (surveyResolvers.Mutation as any).createSurvey({}, {
            tenantId: 'tenant-1',
            customerId: 'cust-1',
          })
        ).rejects.toThrow('Insert constraint violation');
      });
    });

    describe('submitSurveyResponse', () => {
      it('should create survey response and update survey status to completed', async () => {
        const createdResponse = {
          id: 'resp-200',
          surveyId: 'survey-100',
          npsScore: 10,
          comments: 'Everything was great!',
        };

        mockPrisma.surveyResponse.create.mockResolvedValue(createdResponse);
        mockPrisma.survey.update.mockResolvedValue({ id: 'survey-100', status: 'completed' });

        const args = {
          surveyId: 'survey-100',
          npsScore: 10,
          comments: 'Everything was great!',
        };

        const result = await (surveyResolvers.Mutation as any).submitSurveyResponse({}, args);

        expect(result).toEqual(createdResponse);
        expect(mockPrisma.surveyResponse.create).toHaveBeenCalledTimes(1);
        expect(mockPrisma.surveyResponse.create).toHaveBeenCalledWith({
          data: {
            surveyId: 'survey-100',
            npsScore: 10,
            comments: 'Everything was great!',
          },
        });

        expect(mockPrisma.survey.update).toHaveBeenCalledTimes(1);
        expect(mockPrisma.survey.update).toHaveBeenCalledWith({
          where: { id: 'survey-100' },
          data: { status: 'completed' },
        });
      });

      it('should set comments to null when omitted', async () => {
        const createdResponse = {
          id: 'resp-201',
          surveyId: 'survey-101',
          npsScore: 8,
          comments: null,
        };

        mockPrisma.surveyResponse.create.mockResolvedValue(createdResponse);
        mockPrisma.survey.update.mockResolvedValue({ id: 'survey-101', status: 'completed' });

        const args = {
          surveyId: 'survey-101',
          npsScore: 8,
        };

        const result = await (surveyResolvers.Mutation as any).submitSurveyResponse({}, args);

        expect(result).toEqual(createdResponse);
        expect(mockPrisma.surveyResponse.create).toHaveBeenCalledWith({
          data: {
            surveyId: 'survey-101',
            npsScore: 8,
            comments: null,
          },
        });
        expect(mockPrisma.survey.update).toHaveBeenCalledWith({
          where: { id: 'survey-101' },
          data: { status: 'completed' },
        });
      });

      it('should propagate database error when response creation fails', async () => {
        mockPrisma.surveyResponse.create.mockRejectedValue(new Error('FK constraint error'));

        await expect(
          (surveyResolvers.Mutation as any).submitSurveyResponse({}, {
            surveyId: 'non-existent',
            npsScore: 5,
          })
        ).rejects.toThrow('FK constraint error');

        expect(mockPrisma.survey.update).not.toHaveBeenCalled();
      });

      it('should propagate database error when survey status update fails', async () => {
        mockPrisma.surveyResponse.create.mockResolvedValue({ id: 'resp-202' });
        mockPrisma.survey.update.mockRejectedValue(new Error('Update failed'));

        await expect(
          (surveyResolvers.Mutation as any).submitSurveyResponse({}, {
            surveyId: 'survey-100',
            npsScore: 7,
          })
        ).rejects.toThrow('Update failed');
      });
    });
  });
});
