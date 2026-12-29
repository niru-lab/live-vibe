interface Props {
  artist: string;
  onChange: (v: string) => void;
}

/** Optional free-text field under the genres: favourite artist(s), comma-separated if several. */
export default function StepArtist({ artist, onChange }: Props) {
  return (
    <input
      type="text"
      value={artist}
      onChange={(e) => onChange(e.target.value.slice(0, 120))}
      placeholder="z. B. Peggy Gou, Fred again.. (optional)"
      aria-label="Lieblings-Artists (optional)"
      autoComplete="off"
      style={{
        width: '100%',
        background: 'rgba(255,255,255,0.05)',
        border: '0.5px solid rgba(255,255,255,0.1)',
        borderRadius: 14,
        color: '#fff',
        padding: '14px 16px',
        fontSize: 16,
        outline: 'none',
        fontFamily: 'inherit',
      }}
    />
  );
}
