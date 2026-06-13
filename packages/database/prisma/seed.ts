import { PrismaClient, Role, ChildStatus } from '@prisma/client';

const prisma = new PrismaClient();

// Sample hashed password (for 'password123' using PBKDF2 format used in api)
const DEFAULT_PASSWORD_HASH = 'aaa1ff1a2a0aca1afceca451f27504c3:26d6dcf4c93725ca111fc78a4ec60a9fc4e214f3d9b51475668aca5a9feac57b90a471c6cef1cf2a0ef265c0d1e9edde6acdb9c07fa105eeb5262b3b051fe376';

async function main() {
  console.log('🌱 Starting database seeding...');

  // 1. Create Organization
  const organization = await prisma.organization.create({
    data: {
      name: 'Sunny Days Daycare & Preschool',
      settings: {
        currency: 'USD',
        timezone: 'America/New_York',
        allowSmsNotifications: true,
      },
    },
  });
  console.log(`🏢 Created Organization: ${organization.name} (${organization.id})`);

  // 2. Create Grades
  const toddlerGrade = await prisma.grade.create({
    data: {
      organizationId: organization.id,
      name: 'Toddler Division',
      description: 'Children aged 18 to 36 months',
    },
  });

  const preschoolGrade = await prisma.grade.create({
    data: {
      organizationId: organization.id,
      name: 'Preschool Division',
      description: 'Children aged 3 to 5 years',
    },
  });
  console.log('🎓 Created Grades: Toddler Division, Preschool Division');

  // 3. Create Classes (before assigning teacher)
  const littleDucksClass = await prisma.class.create({
    data: {
      organizationId: organization.id,
      gradeId: toddlerGrade.id,
      name: 'Little Ducks',
      room: 'Room 101',
      capacity: 10,
    },
  });

  const littleBearsClass = await prisma.class.create({
    data: {
      organizationId: organization.id,
      gradeId: toddlerGrade.id,
      name: 'Little Bears',
      room: 'Room 102',
      capacity: 10,
    },
  });

  const blueJaysClass = await prisma.class.create({
    data: {
      organizationId: organization.id,
      gradeId: preschoolGrade.id,
      name: 'Blue Jays',
      room: 'Room 201',
      capacity: 15,
    },
  });

  const redRobinsClass = await prisma.class.create({
    data: {
      organizationId: organization.id,
      gradeId: preschoolGrade.id,
      name: 'Red Robins',
      room: 'Room 202',
      capacity: 15,
    },
  });
  console.log('🏫 Created Classes: Little Ducks, Little Bears, Blue Jays, Red Robins');

  // 4. Create Owner User
  const ownerUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: 'owner@sunnydays.com',
      passwordHash: DEFAULT_PASSWORD_HASH,
      phone: '+15550000001',
      role: Role.OWNER,
      profile: {
        create: {
          firstName: 'Sarah',
          lastName: 'Jenkins',
          avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2',
        },
      },
      staff: {
        create: {
          organizationId: organization.id,
          role: 'Director',
          status: 'ACTIVE',
          hireDate: new Date('2024-01-01'),
        },
      },
    },
  });
  console.log(`🔑 Created Owner User: ${ownerUser.email}`);

  // 5. Create Teacher User
  const teacherUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: 'teacher@sunnydays.com',
      passwordHash: DEFAULT_PASSWORD_HASH,
      phone: '+15550000002',
      role: Role.TEACHER,
      profile: {
        create: {
          firstName: 'John',
          lastName: 'Doe',
          avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
        },
      },
      staff: {
        create: {
          organizationId: organization.id,
          role: 'Lead Teacher',
          status: 'ACTIVE',
          hireDate: new Date('2024-02-15'),
        },
      },
    },
    include: {
      staff: true,
    },
  });
  console.log(`🧑‍🏫 Created Teacher User: ${teacherUser.email}`);

  // Assign the teacher to the Little Ducks class
  if (teacherUser.staff) {
    await prisma.class.update({
      where: { id: littleDucksClass.id },
      data: { teacherId: teacherUser.staff.id },
    });
    console.log(`🔗 Assigned John Doe to teach class: ${littleDucksClass.name}`);
  }

  // 6. Create Parent 1 & Child 1
  const parent1 = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: 'parent1@gmail.com',
      passwordHash: DEFAULT_PASSWORD_HASH,
      phone: '+15550000003',
      role: Role.PARENT,
      profile: {
        create: {
          firstName: 'Emily',
          lastName: 'Smith',
        },
      },
    },
  });

  const child1 = await prisma.child.create({
    data: {
      organizationId: organization.id,
      classId: littleDucksClass.id,
      firstName: 'Tommy',
      lastName: 'Smith',
      dateOfBirth: new Date('2023-04-12'),
      gender: 'Male',
      medicalInfo: 'Peanut allergy - carries EpiPen.',
      status: ChildStatus.ACTIVE,
      enrollmentDate: new Date('2025-09-01'),
      authorizedPickups: [
        { name: 'Emily Smith', phone: '+15550000003', relationship: 'Mother' },
        { name: 'Robert Smith', phone: '+15550000004', relationship: 'Uncle' },
      ],
      parents: {
        create: {
          parentId: parent1.id,
        },
      },
    },
  });
  console.log(`👶 Created Parent Emily Smith and Child ${child1.firstName} ${child1.lastName} (assigned to ${littleDucksClass.name})`);

  // 7. Create Parent 2 & Child 2
  const parent2 = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: 'parent2@gmail.com',
      passwordHash: DEFAULT_PASSWORD_HASH,
      phone: '+15550000005',
      role: Role.PARENT,
      profile: {
        create: {
          firstName: 'Michael',
          lastName: 'Brown',
        },
      },
    },
  });

  const child2 = await prisma.child.create({
    data: {
      organizationId: organization.id,
      classId: blueJaysClass.id,
      firstName: 'Sophia',
      lastName: 'Brown',
      dateOfBirth: new Date('2022-07-20'),
      gender: 'Female',
      medicalInfo: 'None',
      status: ChildStatus.ACTIVE,
      enrollmentDate: new Date('2025-09-01'),
      authorizedPickups: [
        { name: 'Michael Brown', phone: '+15550000005', relationship: 'Father' },
      ],
      parents: {
        create: {
          parentId: parent2.id,
        },
      },
    },
  });
  console.log(`👶 Created Parent Michael Brown and Child ${child2.firstName} ${child2.lastName} (assigned to ${blueJaysClass.name})`);

  console.log('✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
