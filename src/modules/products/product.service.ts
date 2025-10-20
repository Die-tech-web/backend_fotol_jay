import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

export class ProductService {
  async createProduct(data: {
    title: string;
    description: string;
    priceCfa?: number | null;
    sellerId: string;
    photos: { url: string; filename: string; mimeType?: string; size?: number }[];
  }) {
    const product = await prisma.product.create({
      data: {
        title: data.title,
        description: data.description,
        priceCfa: data.priceCfa || null,
        sellerId: data.sellerId,
        photos: {
          create: data.photos,
        },
      },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });
    return product;
  }

  async getProducts(filters: {
    status?: ProductStatus;
    isVip?: boolean;
    sellerId?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = {
      status: { not: ProductStatus.SUPPRIME }
    };
    if (filters.status) where.status = filters.status;
    if (filters.isVip !== undefined) where.isVip = filters.isVip;
    if (filters.sellerId) where.sellerId = filters.sellerId;

    const products = await prisma.product.findMany({
      where,
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, username: true, displayName: true, phone: true },
        },
        _count: {
          select: { views: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: filters.limit || 20,
      skip: filters.offset || 0,
    });

    // Transform to match frontend interface
    return products.map(product => ({
      ...product,
      views: product._count.views,
      _count: undefined, // Remove _count
    }));
  }

  async getProductById(id: string, viewerId: string | undefined) {
    console.log('getProductById appelé avec id:', id, 'viewerId:', viewerId);

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, username: true, displayName: true, phone: true },
        },
        views: {
          select: { viewedAt: true },
          orderBy: { viewedAt: 'desc' },
          take: 10,
        },
        _count: {
          select: { views: true },
        },
      },
    });

    console.log('Produit trouvé en DB:', product ? 'OUI' : 'NON');
    if (product) {
      console.log('Prix du produit en DB:', product.priceCfa);
      console.log('Vendeur en DB:', product.seller ? 'OUI' : 'NON');
      if (product.seller) {
        console.log('Téléphone vendeur en DB:', product.seller.phone);
        console.log('Email vendeur en DB:', product.seller.email);
        console.log('DisplayName vendeur en DB:', product.seller.displayName);
        console.log('Username vendeur en DB:', product.seller.username);
      }
    }

    if (!product) {
      throw new Error('Product not found');
    }

    // Increment view count
    await prisma.productView.create({
      data: {
        productId: id,
        viewerId: viewerId || null,
      },
    });

    // Transform to match frontend interface
    const transformedProduct = {
      ...product,
      views: product._count.views,
      _count: undefined, // Remove _count
    };

    console.log('Produit transformé retourné:', transformedProduct);
    console.log('Prix transformé:', transformedProduct.priceCfa);
    console.log('Vendeur transformé:', transformedProduct.seller);

    return transformedProduct;
  }

  async updateProduct(id: string, sellerId: string, data: {
    title?: string;
    description?: string;
    priceCfa?: number;
    photos?: { url: string; filename: string; mimeType?: string; size?: number }[];
  }) {
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    if (product.sellerId !== sellerId) {
      throw new Error('Unauthorized');
    }

    if (product.status !== ProductStatus.EN_ATTENTE) {
      throw new Error('Cannot modify validated product');
    }

    const updateData: any = {};
    if (data.title) updateData.title = data.title;
    if (data.description) updateData.description = data.description;
    if (data.priceCfa !== undefined) updateData.priceCfa = data.priceCfa;
    if (data.photos) {
      updateData.photos = {
        deleteMany: {},
        create: data.photos,
      };
    }

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: updateData,
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });

    return updatedProduct;
  }

  async republishProduct(id: string, sellerId: string) {
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    if (product.sellerId !== sellerId) {
      throw new Error('Unauthorized');
    }

    if (product.status !== ProductStatus.EN_ATTENTE && product.status !== ProductStatus.VALIDE) {
      throw new Error('Cannot republish product');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        publishedAt: now,
        expiresAt,
        lastRepublishAt: now,
        status: ProductStatus.EN_ATTENTE,
      },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });

    return updatedProduct;
  }

  async updateProductStatus(id: string, moderatorId: string, status: ProductStatus, reason?: string) {
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    const fromStatus = product.status;

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        status,
      },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });

    // Log moderation action
    const moderationLog = await prisma.moderationLog.create({
      data: {
        productId: id,
        moderatorId: moderatorId!,
        decision: status,
        reason: reason || null,
      },
    });

    // Log history
    await prisma.productHistory.create({
      data: {
        productId: id,
        action: `Status changed to ${status}`,
        fromStatus,
        toStatus: status,
        actorId: moderatorId!,
        note: reason || null,
      },
    });

    // Create notification for the seller
    const { NotificationService } = await import('../notifications/notification.service.js');
    const notificationService = new NotificationService();

    let notificationTitle = '';
    let notificationBody = '';

    if (status === ProductStatus.VALIDE) {
      notificationTitle = 'Produit approuvé';
      notificationBody = `Votre produit "${product.title}" a été approuvé par notre équipe de modération.`;
    } else if (status === ProductStatus.REJETE) {
      notificationTitle = 'Produit rejeté';
      notificationBody = `Votre produit "${product.title}" a été rejeté. ${reason ? `Raison: ${reason}` : ''}`;
    }

    if (notificationTitle && notificationBody) {
      await notificationService.createNotification(
        product.sellerId,
        'MODERATION_DECISION',
        notificationTitle,
        notificationBody,
        { productId: id, status },
        moderationLog.id
      );
    }

    return updatedProduct;
  }

  async deleteProduct(id: string, userId: string, userRole: string) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        photos: true,
        views: true,
        moderationLogs: true,
        history: true,
      },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    if (product.sellerId !== userId && userRole !== 'ADMIN') {
      throw new Error('Unauthorized');
    }

    // Delete associated photos from filesystem and database
    for (const photo of product.photos) {
      const fs = await import('fs');
      const path = await import('path');
      const filename = photo.url.split('/').pop()!;
      const filepath = path.join('uploads', filename);
      if (fs.existsSync(filepath)) {
        fs.unlinkSync(filepath);
      }
      // Delete photo views
      await prisma.photoView.deleteMany({
        where: { photoId: photo.id },
      });
    }

    // Delete photos
    await prisma.photo.deleteMany({
      where: { productId: id },
    });

    // Delete product views
    await prisma.productView.deleteMany({
      where: { productId: id },
    });

    // Delete moderation logs
    await prisma.moderationLog.deleteMany({
      where: { productId: id },
    });

    // Delete history
    await prisma.productHistory.deleteMany({
      where: { productId: id },
    });

    // Hard delete the product
    await prisma.product.delete({
      where: { id },
    });

    return { message: 'Product deleted' };
  }

  async setVip(id: string, userId: string, userRole: string, durationDays: number = 30) {
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    if (product.sellerId !== userId && userRole !== 'ADMIN') {
      throw new Error('Unauthorized');
    }

    const vipUntil = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        isVip: true,
        vipUntil,
      },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });

    return updatedProduct;
  }

  async markAsSold(id: string, sellerId: string) {
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    if (product.sellerId !== sellerId) {
      throw new Error('Unauthorized');
    }

    if (product.status !== ProductStatus.VALIDE) {
      throw new Error('Only validated products can be marked as sold');
    }

    const fromStatus = product.status;

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        status: ProductStatus.VENDU,
      },
      include: {
        photos: true,
        seller: {
          select: { id: true, email: true, displayName: true, phone: true },
        },
      },
    });

    // Log history
    await prisma.productHistory.create({
      data: {
        productId: id,
        action: 'Product marked as sold',
        fromStatus,
        toStatus: ProductStatus.VENDU,
        actorId: sellerId,
      },
    });

    // Create notification for the seller
    const { NotificationService } = await import('../notifications/notification.service.js');
    const notificationService = new NotificationService();

    await notificationService.createNotification(
      sellerId,
      'GENERIC',
      'Produit marqué comme vendu',
      `Votre produit "${product.title}" a été marqué comme vendu avec succès.`,
      { productId: id, status: 'VENDU' }
    );

    return updatedProduct;
  }
}