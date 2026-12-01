const mockPrisma = {
  job: {
    create: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
  },
  serviceContract: {
    count: jest.fn(),
  },
  technician: {
    count: jest.fn(),
  },
};

jest.mock('@prisma/client', () => {
  return {
    PrismaClient: jest.fn(() => mockPrisma),
  };
});

import { bookingResolvers } from '../src/domains/dispatch/bookingResolvers';

describe('bookingResolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Query', () => {
    describe('bookingSlots', () => {
      it('should return available booking slots for a requested date', async () => {
        const result = await (bookingResolvers.Query as any).bookingSlots({}, { date: '2026-10-15' });

        expect(result).toEqual([
          { time: '08:00', available: true },
          { time: '10:00', available: true },
          { time: '12:00', available: true },
          { time: '14:00', available: true },
        ]);
      });

      it('should return 4 available slots regardless of date string format', async () => {
        const result = await (bookingResolvers.Query as any).bookingSlots({}, { date: '2026-12-25' });

        expect(result).toHaveLength(4);
        result.forEach((slot: { time: string; available: boolean }) => {
          expect(slot.available).toBe(true);
          expect(typeof slot.time).toBe('string');
        });
      });
      it('should mark overlapping slots unavailable when technician capacity is full', async () => {
        mockPrisma.technician.count.mockResolvedValue(1);
        mockPrisma.job.findMany.mockResolvedValue([
          { scheduledStart: '2026-10-15T12:00:00.000Z', scheduledEnd: '2026-10-15T14:00:00.000Z' },
        ]);

        const result = await (bookingResolvers.Query as any).bookingSlots({}, { date: '2026-10-15' });

        expect(result).toEqual([
          { time: '08:00', available: true },
          { time: '10:00', available: true },
          { time: '12:00', available: false },
          { time: '14:00', available: true },
        ]);
      });
    });
  });

  describe('Mutation', () => {
    describe('createBooking', () => {
      it('should auto-approve a scheduled job booking for repeat customers', async () => {
        const date = '2026-10-20';
        const time = '10:00';
        const expectedStart = new Date(`${date}T${time}:00Z`);
        const expectedEnd = new Date(expectedStart.getTime() + 2 * 60 * 60 * 1000);

        const mockJob = {
          id: 'job-101',
          tenantId: 'tenant-uuid-1',
          customerId: 'cust-uuid-1',
          propertyId: 'prop-uuid-1',
          status: 'scheduled',
          scheduledStart: expectedStart,
          scheduledEnd: expectedEnd,
        };

        mockPrisma.job.count.mockResolvedValue(1);
        mockPrisma.job.create.mockResolvedValue(mockJob);

        const args = {
          tenantId: 'tenant-uuid-1',
          customerId: 'cust-uuid-1',
          propertyId: 'prop-uuid-1',
          date,
          time,
          notes: 'Customer prefers front yard service only',
        };

        const result = await (bookingResolvers.Mutation as any).createBooking({}, args);

        expect(result).toEqual({ ...mockJob, autoApproved: true });
        expect(mockPrisma.job.create).toHaveBeenCalledTimes(1);
        expect(mockPrisma.job.create).toHaveBeenCalledWith({
          data: {
            tenantId: 'tenant-uuid-1',
            customerId: 'cust-uuid-1',
            propertyId: 'prop-uuid-1',
            status: 'scheduled',
            scheduledStart: expectedStart,
            scheduledEnd: expectedEnd,
          },
        });
      });

      it('should create a draft job pending confirmation for new customers', async () => {
        const date = '2026-11-05';
        const time = '14:00';
        const expectedStart = new Date('2026-11-05T14:00:00Z');
        const expectedEnd = new Date('2026-11-05T16:00:00Z');

        const mockJob = {
          id: 'job-102',
          tenantId: 'tenant-uuid-2',
          customerId: 'cust-uuid-2',
          propertyId: 'prop-uuid-2',
          status: 'draft',
          scheduledStart: expectedStart,
          scheduledEnd: expectedEnd,
        };

        mockPrisma.job.count.mockResolvedValue(0);
        mockPrisma.serviceContract.count.mockResolvedValue(0);
        mockPrisma.job.create.mockResolvedValue(mockJob);

        const args = {
          tenantId: 'tenant-uuid-2',
          customerId: 'cust-uuid-2',
          propertyId: 'prop-uuid-2',
          date,
          time,
        };

        const result = await (bookingResolvers.Mutation as any).createBooking({}, args);

        expect(result).toEqual({ ...mockJob, autoApproved: false });
        expect(mockPrisma.job.create).toHaveBeenCalledWith({
          data: {
            tenantId: 'tenant-uuid-2',
            customerId: 'cust-uuid-2',
            propertyId: 'prop-uuid-2',
            status: 'draft',
            scheduledStart: expectedStart,
            scheduledEnd: expectedEnd,
          },
        });
      });

      it('should propagate database error when job creation fails', async () => {
        mockPrisma.job.create.mockRejectedValue(new Error('Foreign key violation'));

        const args = {
          tenantId: 'invalid-tenant',
          customerId: 'invalid-cust',
          propertyId: 'invalid-prop',
          date: '2026-10-20',
          time: '08:00',
        };

        await expect(
          (bookingResolvers.Mutation as any).createBooking({}, args)
        ).rejects.toThrow('Foreign key violation');
      });
    });
  });
});
