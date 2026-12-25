
import { h, setChildren, icon } from '../../js/core/dom.js';
import { api } from '../../js/core/api.js';
import { state } from '../../js/core/state.js';
import { toast } from '../../js/core/toast.js';
import { openModal } from '../../js/components/modal.js';
import { patchProductLocal } from '../product/store.js';

// একটা product এর সব variant এর স্টক এক জায়গায় বদলানো (− / সংখ্যা / +)
export function openStockModal(item, onSaved) {
  const body = h(
    'div',
    { class: 'stock-body' },
    h('div', { class: 'skeleton' }, 'লোড হচ্ছে…')
  );

  const original = new Map();
  const values = new Map();

  let ready = false;
  let expectedUpdatedAt = null;

  const saveBtn = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      disabled: true,
    },
    'সেভ করুন'
  );

  const sum = h('span', { class: 'muted sm' });

  const reasonInput = h('input', {
    type: 'text',
    class: 'input stock-reason',
    maxlength: 160,
    placeholder: 'স্টক পরিবর্তনের কারণ লিখুন',
    required: true,
  });

  const changed = () =>
    [...values].filter(
      ([id, value]) => value !== original.get(id)
    );

  const refresh = () => {
    const count = changed().length;

    saveBtn.disabled =
      !ready ||
      !Number.isFinite(expectedUpdatedAt) ||
      count === 0;

    sum.textContent = count
      ? `${count} টি পরিবর্তন`
      : '';
  };

  const m = openModal({
    title: item.name,
    body,

    footer: (close) => {
      saveBtn.onclick = async () => {
        const changes = changed();
        const reason = reasonInput.value.trim();

        if (reason.length < 3) {
          toast('স্টক পরিবর্তনের কারণ লিখুন।', 'error');
          return;
        }

        if (
          !ready ||
          !Number.isFinite(expectedUpdatedAt) ||
          !changes.length
        ) {
          return;
        }

        const stock = Object.fromEntries(changes);

        saveBtn.disabled = true;

        try {
          const { item: next } = await api(
            `/products/${item.id}/stock`,
            {
              method: 'PATCH',
              body: {
                stock,
                updatedAt: expectedUpdatedAt,
                reason,
              },
            }
          );

          patchProductLocal(next);

          toast('স্টক আপডেট হয়েছে', 'success');

          close();

          onSaved?.(next);
        } catch (e) {
          toast(e.message, 'error');

          // Conflict হলেও Modal-এর দেওয়া quantity মুছে যাবে না।
          saveBtn.disabled = false;
        }
      };

      return [
         reasonInput,
        sum,
        h('span', { class: 'grow' }),
        h(
          'button',
          {
            class: 'btn btn-secondary',
            type: 'button',
            onclick: close,
          },
          'বাতিল'
        ),
        saveBtn,
      ];
    },
  });

  api(`/products/${item.id}`)
    .then(({ product }) => {
      // Backend getProduct() থেকে পাওয়া version।
      expectedUpdatedAt = product.updatedAt;

      const groups = new Map();

      product.variants.forEach((v) => {
        original.set(v.id, v.stock);
        values.set(v.id, v.stock);

        if (!groups.has(v.color)) {
          groups.set(v.color, []);
        }

        groups.get(v.color).push(v);
      });

      const row = (v) => {
        const input = h('input', {
          type: 'number',
          min: 0,
          inputmode: 'numeric',
          value: v.stock,
          'aria-label': `${v.color} ${v.size} স্টক`,
        });

        const mark = () => {
          const n = values.get(v.id);

          wrap.classList.toggle(
            'low',
            n <= state.lowStock && n > 0
          );

          wrap.classList.toggle('out', n === 0);

          wrap.classList.toggle(
            'edited',
            n !== original.get(v.id)
          );

          refresh();
        };

        const set = (value) => {
          const n = Math.max(
            0,
            Math.min(
              100000,
              Math.round(Number(value) || 0)
            )
          );

          values.set(v.id, n);
          input.value = n;

          mark();
        };

        input.addEventListener('input', () => {
          set(input.value);
        });

        const wrap = h(
          'div',
          { class: 'srow' },

          h(
            'div',
            { class: 'srow-label' },
            h('strong', {}, v.size),
            h('span', { class: 'muted sm' }, v.sku)
          ),

          h(
            'div',
            { class: 'stepper' },

            h(
              'button',
              {
                type: 'button',
                class: 'step',
                'aria-label': 'কমান',
                onclick: () => {
                  set(values.get(v.id) - 1);
                },
              },
              icon('minus')
            ),

            input,

            h(
              'button',
              {
                type: 'button',
                class: 'step',
                'aria-label': 'বাড়ান',
                onclick: () => {
                  set(values.get(v.id) + 1);
                },
              },
              icon('plus')
            )
          )
        );

        mark();

        return wrap;
      };

      setChildren(
        body,
        ...[...groups].map(([color, variants]) =>
          h(
            'div',
            { class: 'sgroup' },
            h('div', { class: 'vlabel' }, color),
            ...variants.map(row)
          )
        )
      );

      ready = true;
      refresh();
    })
    .catch((e) => {
      setChildren(
        body,
        h('p', { class: 'muted' }, e.message)
      );
    });

  return m;
}
