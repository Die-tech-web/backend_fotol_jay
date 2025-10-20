import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed process...');

  try {
    // Create admin user
    console.log('Creating admin user...');
    const adminPassword = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.upsert({
      where: { email: 'admin@fotoljay.com' },
      update: {},
      create: {
        email: 'admin@fotoljay.com',
        passwordHash: adminPassword,
        role: 'ADMIN',
        displayName: 'Administrateur',
      },
    });
    console.log('Admin user created:', admin.email);

    // Create moderator user
    console.log('Creating moderator user...');
    const modPassword = await bcrypt.hash('mod123', 10);
    const mod = await prisma.user.upsert({
      where: { email: 'mod@fotoljay.com' },
      update: {},
      create: {
        email: 'mod@fotoljay.com',
        passwordHash: modPassword,
        role: 'MODERATEUR',
        displayName: 'Modérateur',
      },
    });
    console.log('Moderator user created:', mod.email);

    // Create vendor user
    console.log('Creating vendor user...');
    const vendorPassword = await bcrypt.hash('vendeur123', 10);
    const vendor = await prisma.user.upsert({
      where: { email: 'vendeur@fotoljay.com' },
      update: {},
      create: {
        email: 'vendeur@fotoljay.com',
        passwordHash: vendorPassword,
        role: 'VENDEUR',
        displayName: 'Vendeur',
        phone: '778801947',
      },
    });
    console.log('Vendor user created:', vendor.email, 'with phone:', vendor.phone);

    // Create a sample product for testing
    console.log('Creating sample product...');
    const product = await prisma.product.upsert({
      where: { id: 'sample-product-1' },
      update: {},
      create: {
        id: 'sample-product-1',
        title: 'Téléphone Samsung Galaxy A54',
        description: 'Téléphone Samsung Galaxy A54 5G en excellent état, 128GB de stockage, double SIM, écran AMOLED 6.4", appareil photo 50MP, batterie 5000mAh. Garantie 6 mois.',
        priceCfa: 350000,
        sellerId: vendor.id,
        status: 'VALIDE',
        photos: {
          create: {
            url: 'http://localhost:3000/uploads/sample-phone.jpg',
            filename: 'sample-phone.jpg',
            mimeType: 'image/jpeg',
            size: 1024000,
            capturedWithCamera: false,
          },
        },
      },
    });
    console.log('Sample product created:', product.title, 'with price:', product.priceCfa, 'CFA');

    // Verify data
    const userCount = await prisma.user.count();
    console.log(`Total users in database: ${userCount}`);

    console.log('Seed completed successfully: Admin, Moderator and Vendor accounts created');
  } catch (error) {
    console.error('Error during seeding:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });