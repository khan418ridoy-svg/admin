import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { isAdmin } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { navigate } from '../../js/core/router.js';
import { asciiSlug } from '../../js/core/format.js';
import { confirmDialog } from '../../js/components/modal.js';
import { field } from '../../js/components/form.js';
import { loadCatalog, sortedEntries } from '../catalog/store.js';
import { invalidateProducts, loadBuyPrices, setBuyLocal } from './store.js';
import { classificationCard } from './classification.js';
import { variantsCard } from './variants.js';
import { imageGallery } from './images.js';
import { tagsCard } from './tags.js';

const val = (x) => (x === null || x === undefined ? '' : x);
const num = (x) => (x === '' || x === null || x === undefined ? null : Number(x));

function fromDoc(p, buy) {
  return {
    id: p.id,
    isNew: false,
    updatedAt: p.updatedAt ?? null,
    name: p.name,
    description: p.description || '',
    sku: p.sku,
    barcode: p.barcode,
    slug: p.slug,
    price: val(p.price),
    discountPrice: val(p.discountPrice),
    buyPrice: val(buy?.b),
    images: [...p.images],
    colors: p.colors.map((c, i) => ({
      name: c.name,
      slug: asciiSlug(c.name) || `c${i + 1}`,
      images: [...c.images],
    })),
    variants: p.variants.map((v) => ({
      ...v,
      price: val(v.price),
      discountPrice: val(v.discountPrice),
      buy: val(buy?.v?.[v.id]),
    })),
    tags: [...p.tags],
    status: p.status,
    selection: Object.fromEntries(
      p.catalog.map((c) => [
        c.collectionId,
        Object.fromEntries(
          c.categories.map((k) => [
            k.categoryId,
            [...k.subcategoryIds],
          ])
        ),
      ])
    ),
  };
}

function toPayload(P, admin) {
  return {
    id: P.id,
    ...(!P.isNew ? { updatedAt: P.updatedAt } : {}),
    name: P.name,
    description: P.description,
    price: num(P.price),
    discountPrice: num(P.discountPrice),
    status: P.status,
    images: P.images,
    colors: P.colors.map((c) => ({
      name: c.name,
      images: c.images,
    })),
    variants: P.variants.map((v) => ({
      id: v.id,
      color: v.color,
      size: v.size,
      stock: Number(v.stock) || 0,
      price: num(v.price),
      discountPrice: num(v.discountPrice),
    })),
    tags: P.tags,
    catalog: Object.entries(P.selection).map(([collectionId, cats]) => ({
      collectionId,
      categories: Object.entries(cats).map(([categoryId, subcategoryIds]) => ({
        categoryId,
        subcategoryIds,
      })),
    })),
    ...(admin
      ? {
          buy: {
            b: num(P.buyPrice),
            v: Object.fromEntries(
              P.variants
                .filter((v) => v.buy !== '' && v.buy !== null)
                .map((v) => [v.id, Number(v.buy)])
            ),
          },
        }
      : {}),
  };
}

const cardHead = (ic, title, extra) =>
  h(
    'div',
    { class: 'pf-head' },
    icon(ic),
    h('h3', {}, title),
    h('span', { class: 'grow' }),
    extra || null
  );

export async function renderProductForm(el, id = null) {
  el.append(h('div', { class: 'skeleton' }, 'লোড হচ্ছে…'));

  const admin = isAdmin();
  let P, catalog;

  try {
    [catalog] = await Promise.all([loadCatalog()]);

    if (id) {
      const [{ product }, buyAll] = await Promise.all([
        api(`/products/${id}`),
        admin ? loadBuyPrices() : null,
      ]);

      P = fromDoc(product, buyAll?.items?.[id]);
    } else {
      const { id: newId } = await api('/products/new-id');

      P = {
        id: newId,
        isNew: true,
        updatedAt: null,
        name: '',
        description: '',
        price: '',
        discountPrice: '',
        buyPrice: '',
        images: [],
        colors: [],
        variants: [],
        tags: [],
        status: 'active',
        selection: {},
      };
    }
  } catch (e) {
    setChildren(
      el,
      h('div', { class: 'empty' }, e.message),
      h(
        'button',
        {
          class: 'btn btn-secondary',
          onclick: () => navigate('/products'),
        },
        'ফিরে যান'
      )
    );
    return;
  }

  const getContext = () => {
    const collections = [];
    const categories = [];

    Object.entries(P.selection).forEach(([cid, cats]) => {
      const col = catalog.find((c) => c.id === cid);

      if (col) collections.push(col.name);

      Object.entries(cats).forEach(([ck, subs]) => {
        const cat = col?.categories?.[ck];

        if (cat) categories.push(cat.name);

        subs.forEach((sk) => {
          if (cat?.subs?.[sk]) categories.push(cat.subs[sk].name);
        });
      });
    });

    return {
      collections,
      categories,
      colors: P.colors.map((c) => c.name),
    };
  };

  const text = (key, props = {}) =>
    h('input', {
      value: P[key],
      oninput: (e) => {
        P[key] = e.target.value;
      },
      ...props,
    });

  const readonly = (value) => h('input', { value, readonly: true, class: 'ro' });

  const basic = h(
    'section',
    { class: 'card pf-card pf-basic' },
    cardHead('info-circle', 'মূল তথ্য'),
    h(
      'div',
      { class: 'form-stack' },
      field(
        'নাম',
        text('name', {
          placeholder: 'যেমন: Cotton Three Piece',
          maxlength: 150,
        })
      ),
      field(
        'বিবরণ',
        h(
          'textarea',
          {
            rows: 3,
            maxlength: 3000,
            oninput: (e) => {
              P.description = e.target.value;
            },
          },
          P.description
        )
      ),
      h(
        'div',
        { class: 'two' },
        field('SKU', readonly(P.isNew ? 'সেভ করলে অটো' : P.sku)),
        field('Barcode (EAN-13)', readonly(P.isNew ? 'সেভ করলে অটো' : P.barcode))
      ),
      P.isNew ? null : field('Slug', readonly(P.slug))
    )
  );

  const price = h(
    'section',
    { class: 'card pf-card pf-price' },
    cardHead(
      'currency-taka',
      'দাম',
      admin
        ? h('span', { class: 'lock' }, icon('lock'), 'Buy price শুধু admin')
        : null
    ),
    h(
      'div',
      { class: 'two' },
      field(
        'Real price',
        text('price', {
          type: 'number',
          min: 0,
          inputmode: 'decimal',
          placeholder: '1590',
        })
      ),
      field(
        'Discount price',
        text('discountPrice', {
          type: 'number',
          min: 0,
          inputmode: 'decimal',
          placeholder: 'ঐচ্ছিক',
        })
      )
    ),
    admin
      ? h(
          'div',
          { class: 'pf-gap' },
          field(
            'Buy price',
            text('buyPrice', {
              type: 'number',
              min: 0,
              inputmode: 'decimal',
              placeholder: 'কেনা দাম',
            }),
            'এই তথ্য আলাদা private জায়গায় থাকে'
          )
        )
      : null
  );

  const images = h(
    'section',
    { class: 'card pf-card pf-images' },
    cardHead('photo', 'মূল ছবি'),
    imageGallery({
      folder: `nishat/products/${P.id}/main`,
      images: P.images,
      max: 10,
      mainLabel: true,
    }),
    h('p', { class: 'muted sm' }, 'প্রথম ছবিটি Main। তীর দিয়ে ক্রম বদলান।')
  );

  const save = h(
    'button',
    { class: 'btn btn-primary', type: 'button', onclick: onSave },
    icon('device-floppy'),
    'সেভ করুন'
  );

  async function onSave() {
    if (!P.name.trim()) return toast('নাম দিন', 'error');
    if (!P.price) return toast('Real price দিন', 'error');
    if (!Object.keys(P.selection).length) {
      return toast('অন্তত একটা collection বাছুন', 'error');
    }
    if (!P.variants.length) {
      return toast('অন্তত একটা রঙ ও সাইজ দিন', 'error');
    }

    save.disabled = true;

    try {
      const body = toPayload(P, admin);

      const res = P.isNew
        ? await api('/products', { method: 'POST', body })
        : await api(`/products/${P.id}`, { method: 'PUT', body });

      if (admin) {
        setBuyLocal(
          P.id,
          body.buy.b !== null || Object.keys(body.buy.v).length
            ? body.buy
            : null
        );
      }

      invalidateProducts();
      toast('সেভ হয়েছে', 'success');
      navigate('/products');
      return res;
    } catch (e) {
      toast(e.message, 'error');
      save.disabled = false;
    }
  }

  async function onDelete() {
    const ok = await confirmDialog({
      title: 'Product মুছবেন?',
      message: `"${P.name}" ও এর সব ছবি মুছে যাবে।`,
      confirmText: 'মুছুন',
      danger: true,
    });

    if (!ok) return;

    try {
      await api(`/products/${P.id}`, { method: 'DELETE' });
      setBuyLocal(P.id, null);
      invalidateProducts();
      toast('মুছে গেছে', 'success');
      navigate('/products');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  setChildren(
    el,
    h(
      'button',
      { class: 'back', onclick: () => navigate('/products') },
      icon('arrow-left'),
      'Products'
    ),
    h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        {},
        h('h1', {}, P.isNew ? 'নতুন Product' : 'Product সম্পাদনা'),
        P.isNew ? null : h('p', { class: 'muted' }, P.sku)
      ),
      !P.isNew && admin
        ? h(
            'button',
            { class: 'btn btn-danger', type: 'button', onclick: onDelete },
            icon('trash'),
            'মুছুন'
          )
        : null
    ),
    h(
      'div',
      { class: 'pf-grid' },
      h('div', { class: 'pf-col' }, basic, price, variantsCard(P, { admin })),
      h(
        'div',
        { class: 'pf-col' },
        classificationCard(P, catalog),
        images,
        tagsCard(P, getContext)
      )
    ),
    h(
      'div',
      { class: 'save-bar' },
      h(
        'button',
        {
          class: 'btn btn-secondary',
          type: 'button',
          onclick: () => navigate('/products'),
        },
        'বাতিল'
      ),
      save
    )
  );
}
