export const Section = ({ title, children }) => <section className="ssec"><h2 className="label">{title}</h2><div className="scard">{children}</div></section>;
export const Setting = ({ name, note, children }) => (
  <div className="srow"><span className="srow__text"><b>{name}</b>{note && <small>{note}</small>}</span><span className="srow__control">{children}</span></div>
);
export const Choice = ({ value, options, onPick }) => (
  <span className="chips" role="radiogroup">
    {options.map(([id, name, dot]) => (
      <button key={String(id)} type="button" role="radio" aria-checked={id === value} className={'chip' + (id === value ? ' is-on' : '')} onClick={() => onPick(id)}>
        {dot && <i className="accent__dot" data-swatch={id} />}<span translate={dot ? 'no' : undefined}>{name}</span>
      </button>
    ))}
  </span>
);
