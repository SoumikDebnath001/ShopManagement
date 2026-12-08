import categoryModel from '../Models/category.model.js';
import subCategoryModel from '../Models/subCategory.model.js';
import productModel from '../Models/product.model.js';
import { checkName, isId, isValidSku, normalizeSku, validateProduct } from '../utils/catalogValidate.js';

const bad = (res, message, code = 'VALIDATION_ERROR') => res.status(400).json({ code, message });
const notFound = (res, what) => res.status(404).json({ code: 'NOT_FOUND', message: `${what} not found.` });
const conflict = (res, message, code = 'CONFLICT') => res.status(409).json({ code, message });

// Escape user text before using it inside a regular expression.
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const loadById = async (Model, id, res, what, select) => {
  if (!isId(id)) {
    bad(res, `Invalid ${what.toLowerCase()} id.`, 'INVALID_ID');
    return null;
  }
  const query = Model.findById(id);
  if (select) query.select(select);
  const doc = await query;
  if (!doc) notFound(res, what);
  return doc;
};

// =============================================================================== Categories

// GET /api/admin/categories  → every category with its sub-categories and product count.
export const listCategories = async (_req, res, next) => {
  try {
    const [categories, subCategories, counts] = await Promise.all([
      categoryModel.find().sort({ name: 1 }).collation({ locale: 'en' }),
      subCategoryModel.find().sort({ name: 1 }).collation({ locale: 'en' }),
      productModel.aggregate([{ $group: { _id: '$subCategory', count: { $sum: 1 } } }]),
    ]);
    const productCount = new Map(counts.map((c) => [String(c._id), c.count]));
    const subsByCategory = new Map();
    for (const sub of subCategories) {
      const key = String(sub.category);
      if (!subsByCategory.has(key)) subsByCategory.set(key, []);
      subsByCategory.get(key).push({ ...sub.toJSON(), productCount: productCount.get(String(sub._id)) ?? 0 });
    }
    res.json({
      categories: categories.map((c) => {
        const subCategories = subsByCategory.get(String(c._id)) ?? [];
        return {
          ...c.toJSON(),
          subCategories,
          productCount: subCategories.reduce((sum, s) => sum + s.productCount, 0),
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/categories  { name }
export const createCategory = async (req, res, next) => {
  try {
    const err = checkName(req.body?.name, 'Category name');
    if (err) return bad(res, err);
    const category = await categoryModel.create({ name: req.body.name.trim() });
    res.status(201).json({ message: 'Category created.', category: { ...category.toJSON(), subCategories: [] } });
  } catch (error) {
    if (error?.code === 11000) return conflict(res, 'A category with this name already exists.', 'DUPLICATE');
    next(error);
  }
};

// PATCH /api/admin/categories/:id  { name }
export const updateCategory = async (req, res, next) => {
  try {
    const err = checkName(req.body?.name, 'Category name');
    if (err) return bad(res, err);
    const category = await loadById(categoryModel, req.params.id, res, 'Category');
    if (!category) return;
    category.name = req.body.name.trim();
    await category.save();
    res.json({ message: 'Category updated.', category: category.toJSON() });
  } catch (error) {
    if (error?.code === 11000) return conflict(res, 'A category with this name already exists.', 'DUPLICATE');
    next(error);
  }
};

// DELETE /api/admin/categories/:id  → also deletes its sub-categories.
// Refused while products still use it, so no product is left without a category.
export const deleteCategory = async (req, res, next) => {
  try {
    const category = await loadById(categoryModel, req.params.id, res, 'Category');
    if (!category) return;
    const products = await productModel.countDocuments({ category: category._id });
    if (products) {
      return conflict(
        res,
        `${products} product(s) use this category. Move or delete them first.`,
        'IN_USE'
      );
    }
    await subCategoryModel.deleteMany({ category: category._id });
    await category.deleteOne();
    res.json({ message: 'Category deleted.', id: String(category._id) });
  } catch (error) {
    next(error);
  }
};

// =============================================================================== Sub-categories

// POST /api/admin/subcategories  { name, category }
export const createSubCategory = async (req, res, next) => {
  try {
    const { name, category: categoryId } = req.body ?? {};
    const err = checkName(name, 'Sub-category name');
    if (err) return bad(res, err);
    const category = await loadById(categoryModel, categoryId, res, 'Category');
    if (!category) return;
    const sub = await subCategoryModel.create({ name: name.trim(), category: category._id });
    res.status(201).json({ message: 'Sub-category created.', subCategory: { ...sub.toJSON(), productCount: 0 } });
  } catch (error) {
    if (error?.code === 11000) return conflict(res, 'This category already has a sub-category with that name.', 'DUPLICATE');
    next(error);
  }
};

// PATCH /api/admin/subcategories/:id  { name?, category? }
// Moving it to another category moves its products along with it.
export const updateSubCategory = async (req, res, next) => {
  try {
    const { name, category: categoryId } = req.body ?? {};
    if (name === undefined && categoryId === undefined) return bad(res, 'Nothing to update.');
    if (name !== undefined) {
      const err = checkName(name, 'Sub-category name');
      if (err) return bad(res, err);
    }
    const sub = await loadById(subCategoryModel, req.params.id, res, 'Sub-category');
    if (!sub) return;

    let moved = false;
    if (categoryId !== undefined && String(sub.category) !== categoryId) {
      const category = await loadById(categoryModel, categoryId, res, 'Category');
      if (!category) return;
      sub.category = category._id;
      moved = true;
    }
    if (name !== undefined) sub.name = name.trim();
    await sub.save();
    if (moved) await productModel.updateMany({ subCategory: sub._id }, { category: sub.category });

    res.json({ message: 'Sub-category updated.', subCategory: sub.toJSON() });
  } catch (error) {
    if (error?.code === 11000) return conflict(res, 'This category already has a sub-category with that name.', 'DUPLICATE');
    next(error);
  }
};

// DELETE /api/admin/subcategories/:id  (refused while products use it)
export const deleteSubCategory = async (req, res, next) => {
  try {
    const sub = await loadById(subCategoryModel, req.params.id, res, 'Sub-category');
    if (!sub) return;
    const products = await productModel.countDocuments({ subCategory: sub._id });
    if (products) {
      return conflict(res, `${products} product(s) use this sub-category. Move or delete them first.`, 'IN_USE');
    }
    await sub.deleteOne();
    res.json({ message: 'Sub-category deleted.', id: String(sub._id) });
  } catch (error) {
    next(error);
  }
};

// =============================================================================== Products

const populateNames = (query) => query.populate('category', 'name').populate('subCategory', 'name');

const round2 = (n) => Math.round(n * 100) / 100;

// Fast product list: plain objects (no Mongoose documents) and category /
// sub-category names joined from two small look-ups instead of per product.
// Gives the same JSON as product.toJSON() with populated names.
const listPlainProducts = async (filter, { withCost, sort }) => {
  const query = productModel.find(filter).sort(sort).limit(1000).lean();
  if (withCost) query.select('+costPrice');
  if (sort.name) query.collation({ locale: 'en' });
  const [products, categories, subCategories] = await Promise.all([
    query,
    categoryModel.find().select('name').lean(),
    subCategoryModel.find().select('name').lean(),
  ]);
  const cat = new Map(categories.map((c) => [String(c._id), { _id: c._id, name: c.name }]));
  const sub = new Map(subCategories.map((c) => [String(c._id), { _id: c._id, name: c.name }]));
  return products.map(({ __v, ...p }) => ({
    ...p,
    category: cat.get(String(p.category)) ?? null,
    subCategory: sub.get(String(p.subCategory)) ?? null,
    finalPrice: round2(p.price * (1 - (p.discount || 0) / 100)),
  }));
};

// Category and sub-category must exist, and the sub-category must belong to the category.
const checkCategoryPair = async (categoryId, subCategoryId) => {
  const [category, sub] = await Promise.all([
    categoryModel.findById(categoryId),
    subCategoryModel.findById(subCategoryId),
  ]);
  if (!category) return 'Selected category does not exist.';
  if (!sub) return 'Selected sub-category does not exist.';
  if (String(sub.category) !== String(category._id)) return 'That sub-category does not belong to the selected category.';
  return null;
};

const duplicateSku = async (res, sku) => {
  const owner = sku ? await productModel.findOne({ sku }).select('name') : null;
  return conflict(
    res,
    owner ? `This code is already used by “${owner.name}”.` : 'This code is already used by another product.',
    'DUPLICATE_CODE'
  );
};

// Builds the product search filter from ?q=&category=&subCategory=
const productFilter = (query) => {
  const filter = {};
  if (isId(query.category)) filter.category = query.category;
  if (isId(query.subCategory)) filter.subCategory = query.subCategory;
  if (typeof query.q === 'string' && query.q.trim()) {
    // A plain RegExp value (no $regex operator) passes sanitizeFilter and the
    // field setters as-is. The text is escaped, so it only ever matches literally.
    const rx = new RegExp(escapeRegex(query.q.trim().slice(0, 60)), 'i');
    filter.$or = [{ name: rx }, { sku: rx }];
  }
  return filter;
};

// GET /api/admin/products  (admin sees the actual price)
export const listProducts = async (req, res, next) => {
  try {
    const products = await listPlainProducts(productFilter(req.query), { withCost: true, sort: { createdAt: -1 } });
    res.json({ products });
  } catch (error) {
    next(error);
  }
};

// GET /api/employee/products  (same list WITHOUT the actual price)
export const listProductsForEmployee = async (req, res, next) => {
  try {
    const products = await listPlainProducts(productFilter(req.query), { withCost: false, sort: { name: 1 } });
    res.json({ products });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/products     (with the actual price)
// POST /api/employee/products  (without it; the admin adds it later)
const makeCreateProduct = (isAdmin) => async (req, res, next) => {
  try {
    const { errors, value } = validateProduct(req.body, { noCost: !isAdmin });
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });
    const pairError = await checkCategoryPair(value.category, value.subCategory);
    if (pairError) return bad(res, pairError);
    if (value.sku === null) delete value.sku;

    const product = await productModel.create({ ...value, createdBy: req.auth.userId, createdByRole: req.auth.role });
    const query = productModel.findById(product._id);
    if (isAdmin) query.select('+costPrice');
    const full = await populateNames(query);
    res.status(201).json({ message: 'Product added.', product: full.toJSON() });
  } catch (error) {
    if (error?.code === 11000) return duplicateSku(res, normalizeSku(req.body?.sku));
    next(error);
  }
};

export const createProduct = makeCreateProduct(true);
export const createProductForEmployee = makeCreateProduct(false);

// GET /api/admin/products/by-code/:code     (includes the actual price)
// GET /api/employee/products/by-code/:code  (never includes it)
// Finds the product with this barcode / code: used by the scanner, Fast Billing
// and the duplicate-code check. 404 when no product has it.
const makeFindByCode = (includeCost) => async (req, res, next) => {
  try {
    const code = normalizeSku(req.params.code);
    if (!isValidSku(code)) return bad(res, 'Invalid code.');
    let query = productModel.findOne({ sku: code });
    if (includeCost) query.select('+costPrice');
    let product = await populateNames(query);
    // UPC-A: some phones read a 12-digit UPC as a 13-digit EAN with a leading 0.
    const twin = /^\d{12}$/.test(code) ? `0${code}` : /^0\d{12}$/.test(code) ? code.slice(1) : null;
    if (!product && twin) {
      query = productModel.findOne({ sku: twin });
      if (includeCost) query.select('+costPrice');
      product = await populateNames(query);
    }
    if (!product) return notFound(res, 'Product with this code');
    res.json({ product: product.toJSON() });
  } catch (error) {
    next(error);
  }
};

export const findProductByCode = makeFindByCode(true);
export const findProductByCodeForEmployee = makeFindByCode(false);

// PATCH /api/admin/products/:id  (any subset of the product fields)
export const updateProduct = async (req, res, next) => {
  try {
    const { errors, value } = validateProduct(req.body, { partial: true });
    if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0], errors });

    const product = await loadById(productModel, req.params.id, res, 'Product', '+costPrice');
    if (!product) return;

    if (value.category || value.subCategory) {
      const pairError = await checkCategoryPair(
        value.category ?? product.category,
        value.subCategory ?? product.subCategory
      );
      if (pairError) return bad(res, pairError);
    }
    if (value.sku === null) {
      delete value.sku;
      product.sku = undefined; // remove the field so the partial unique index ignores it
    }
    product.set(value);
    await product.save();
    const full = await populateNames(productModel.findById(product._id).select('+costPrice'));
    res.json({ message: 'Product updated.', product: full.toJSON() });
  } catch (error) {
    if (error?.code === 11000) return duplicateSku(res, normalizeSku(req.body?.sku));
    next(error);
  }
};

// DELETE /api/admin/products/:id
export const deleteProduct = async (req, res, next) => {
  try {
    const product = await loadById(productModel, req.params.id, res, 'Product');
    if (!product) return;
    await product.deleteOne();
    res.json({ message: 'Product deleted.', id: String(product._id) });
  } catch (error) {
    next(error);
  }
};
