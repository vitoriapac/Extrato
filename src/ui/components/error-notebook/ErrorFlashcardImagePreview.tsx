import { useEffect, useState } from 'preact/hooks';

export interface ErrorFlashcardImagePreviewProps {
  imageId?: string | null;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
  alt?: string;
  className?: string;
}

/**
 * Carrega e exibe de forma segura a imagem armazenada no IndexedDB via ObjectURL,
 * garantindo revogação ao desmontar ou trocar de cartão.
 */
export function ErrorFlashcardImagePreview({
  imageId,
  onLoadCardImage,
  alt = 'Imagem anexada da questão',
  className = 'max-w-full max-h-72 object-contain rounded-default border border-border-default bg-surface-subtle',
}: ErrorFlashcardImagePreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    if (!imageId || !onLoadCardImage || typeof URL === 'undefined') {
      setObjectUrl('');
      return;
    }

    onLoadCardImage(imageId)
      .then(blob => {
        if (!active || !blob || typeof URL.createObjectURL !== 'function') return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setObjectUrl('');
      });

    return () => {
      active = false;
      if (createdUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [imageId, onLoadCardImage]);

  if (!imageId || !objectUrl) return null;

  return <img src={objectUrl} alt={alt} class={className} />;
}
