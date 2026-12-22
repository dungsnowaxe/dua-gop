import { createUniqueId, For } from 'solid-js';
import { radioButtonGroup } from '../../styled-system/recipes';

/**
 * Native radio buttons styled with Park UI's radio button group recipe, for
 * the 1/2/3/6/12-period chips, payment methods and plan filters.
 */
export function ChoiceChips<T extends string | number>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const name = createUniqueId();
  const classes = radioButtonGroup({ size: 'sm' });
  return (
    <div role="radiogroup" aria-label={props.label} class={[classes.root, 'plan-chips']}>
      <For each={props.options}>
        {(option) => (
          <label
            class={classes.item}
            data-state={option.value === props.value ? 'checked' : 'unchecked'}
          >
            <input
              type="radio"
              name={name}
              value={String(option.value)}
              checked={option.value === props.value}
              onChange={() => props.onChange(option.value)}
            />
            <span class={classes.itemText}>{option.label}</span>
          </label>
        )}
      </For>
    </div>
  );
}
