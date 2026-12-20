import React, { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { ImagePlus, Trash2, Star, Loader2, UploadCloud } from 'lucide-react';

const BUCKET = 'product-images';
const IMAGE_WORKER_URL = 'https://bl-studio-images.studiobruno136.workers.dev';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function isR2ImageUrl(imageUrl) {
  try {
    const url = new URL(imageUrl);
    return url.origin === IMAGE_WORKER_URL && url.pathname.startsWith('/public/');
  } catch { return false; }
}

function getR2Key(imageUrl) {
  const url = new URL(imageUrl);
  return url.pathname.slice('/public/'.length).split('/').map(decodeURIComponent).join('/');
}


export default function ProductImages({ variant, productName, notify }) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [status, setStatus] = useState('');
  const [statusError, setStatusError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  function message(text, isError = false) {
    setStatus(text);
    setStatusError(isError);
    if (notify) notify(text);
  }

  async function loadImages() {
    if (!variant?.id) {
      setImages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('product_images')
      .select('*')
      .eq('variant_id', variant.id)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      message('Erro ao carregar fotos da variação: ' + error.message, true);
      setImages([]);
    } else {
      setImages(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadImages();
  }, [variant?.id]);

  function uploadImages(event) {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = '';
    uploadFiles(files);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    uploadFiles(Array.from(event.dataTransfer?.files || []));
  }

  async function uploadFiles(selectedFiles) {
    const files = Array.from(selectedFiles || []);
    if (!files.length) return;

    setStatusError(false);
    setStatus(`${files.length} arquivo(s) selecionado(s). Preparando envio...`);

    if (!variant?.id) {
      message('Não foi possível identificar esta variação. Feche os detalhes e abra novamente.', true);
      return;
    }

    const invalid = files.find(file => !ALLOWED_TYPES.includes(file.type));
    if (invalid) {
      message(`Formato não permitido em "${invalid.name}". Use JPG, PNG ou WebP.`, true);
      return;
    }

    const tooLarge = files.find(file => file.size > MAX_FILE_SIZE);
    if (tooLarge) {
      message(`"${tooLarge.name}" ultrapassa o limite de 50 MB.`, true);
      return;
    }

    setUploading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      const user = authData?.user;

      if (authError || !user) {
        throw new Error('Não foi possível identificar o usuário logado. Entre novamente no sistema.');
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) throw new Error('Sua sessão expirou. Entre novamente no sistema.');

      let nextOrder = images.length
        ? Math.max(...images.map(image => Number(image.display_order) || 0)) + 1
        : 0;

      let uploadedCount = 0;
      const errors = [];

      for (const file of files) {
        setStatus(`Enviando ${file.name}...`);

        const formData = new FormData();
        formData.append('file', file, file.name);
        formData.append('variantId', variant.id);

        const uploadResponse = await fetch(IMAGE_WORKER_URL + '/api/upload', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + accessToken },
          body: formData
        });
        const uploadResult = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok || !uploadResult.key || !uploadResult.url) {
          errors.push(file.name + ': ' + (uploadResult.error || 'Falha no envio (HTTP ' + uploadResponse.status + ').'));
          continue;
        }

        const { error: insertError } = await supabase
          .from('product_images')
          .insert({ user_id: user.id, variant_id: variant.id, image_url: uploadResult.url, display_order: nextOrder });

        if (insertError) {
          try {
            await fetch(IMAGE_WORKER_URL + '/api/images', {
              method: 'DELETE',
              headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: uploadResult.key, variantId: variant.id })
            });
          } catch (cleanupError) {
            console.error('Falha ao limpar imagem R2 após erro no cadastro:', cleanupError);
          }
          errors.push(file.name + ': ' + insertError.message);
          continue;
        }

        nextOrder += 1;
        uploadedCount += 1;
      }

      await loadImages();

      if (errors.length) {
        message(`${uploadedCount} foto(s) enviada(s). Problema(s): ${errors.join(' | ')}`, true);
      } else if (uploadedCount > 0) {
        message(uploadedCount === 1
          ? 'Foto adicionada a esta variação!'
          : `${uploadedCount} fotos adicionadas a esta variação!`);
      } else {
        message('Nenhuma foto foi enviada. Tente novamente.', true);
      }
    } catch (error) {
      message('Falha no envio: ' + (error?.message || 'Erro desconhecido.'), true);
    } finally {
      setUploading(false);
    }
  }

  async function setMainImage(image) {
    const ordered = [image, ...images.filter(item => item.id !== image.id)];

    const updates = ordered.map((item, index) =>
      supabase.from('product_images')
        .update({ display_order: index })
        .eq('id', item.id)
        .eq('variant_id', variant.id)
    );

    const results = await Promise.all(updates);
    const failed = results.find(result => result.error);

    if (failed) {
      message('Não foi possível alterar a foto principal: ' + failed.error.message, true);
      await loadImages();
      return;
    }

    setImages(ordered.map((item, index) => ({ ...item, display_order: index })));
    message('Foto principal desta variação atualizada!');
  }

  async function deleteImage(image) {
    if (!window.confirm('Deseja realmente excluir esta foto da variação?')) return;

    setDeletingId(image.id);

    if (isR2ImageUrl(image.image_url)) {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        if (sessionError || !accessToken) throw new Error('Sua sessão expirou. Entre novamente no sistema.');
        const key = getR2Key(image.image_url);
        const response = await fetch(IMAGE_WORKER_URL + '/api/images', {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, variantId: variant.id })
        });
        const result = await response.json().catch(() => ({}));
        // Se o objeto já não existir no R2, a exclusão do registro no Supabase
        // ainda deve continuar. Isso torna a operação idempotente e corrige registros órfãos.
        if (!response.ok && response.status !== 404) {
          throw new Error(result.error || 'Falha ao excluir arquivo (HTTP ' + response.status + ').');
        }
      } catch (error) {
        message('Erro ao excluir arquivo do R2: ' + (error?.message || 'Erro desconhecido.'), true);
        setDeletingId(null);
        return;
      }
    } else {
      const marker = `/${BUCKET}/`;
      const markerIndex = image.image_url.indexOf(marker);
      let objectPath = null;
      if (markerIndex >= 0) {
        try { objectPath = decodeURIComponent(image.image_url.slice(markerIndex + marker.length).split('?')[0]); }
        catch { objectPath = null; }
      }
      if (objectPath) {
        const { error: storageError } = await supabase.storage.from(BUCKET).remove([objectPath]);
        if (storageError) {
          message('Erro ao excluir arquivo: ' + storageError.message, true);
          setDeletingId(null);
          return;
        }
      }
    }

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData?.user;

    if (authError || !user) {
      message('Não foi possível confirmar o usuário para remover o registro. Entre novamente no sistema.', true);
      setDeletingId(null);
      await loadImages();
      return;
    }

    const { data: deletedRows, error } = await supabase
      .from('product_images')
      .delete()
      .eq('id', image.id)
      .eq('variant_id', variant.id)
      .eq('user_id', user.id)
      .select('id');

    if (error) {
      message('Erro ao remover registro da foto: ' + error.message, true);
      await loadImages();
    } else if (!deletedRows || deletedRows.length === 0) {
      message('O arquivo do armazenamento foi tratado, mas o banco não confirmou a remoção do registro. A foto foi mantida na lista para evitar falso sucesso.', true);
      await loadImages();
    } else {
      message('Foto excluída!');
      await loadImages();
    }

    setDeletingId(null);
  }

  return (
    <section style={{
      marginTop: 16,
      paddingTop: 14,
      borderTop: '1px solid var(--border, #444)'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap'
      }}>
        <div>
          <strong>Fotos desta variação</strong>
          <div style={{ fontSize: 12, opacity: 0.65, marginTop: 3 }}>
            {images.length} foto(s). A primeira é a foto principal desta variação.
          </div>
        </div>
      </div>

      <div
        onDragEnter={event => {
          event.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragOver={event => {
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={event => {
          event.preventDefault();
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={handleDrop}
        onClick={() => !uploading && variant?.id && inputRef.current?.click()}
        role="button"
        tabIndex={uploading || !variant?.id ? -1 : 0}
        onKeyDown={event => {
          if ((event.key === 'Enter' || event.key === ' ') && !uploading && variant?.id) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label="Adicionar imagens arrastando arquivos ou selecionando no dispositivo"
        style={{
          marginTop: 12,
          padding: '22px 14px',
          border: `2px dashed ${dragging ? '#bd94ff' : 'var(--border, #49365f)'}`,
          borderRadius: 10,
          background: dragging ? 'rgba(189,148,255,0.14)' : 'rgba(113,56,200,0.06)',
          textAlign: 'center',
          cursor: uploading ? 'wait' : 'pointer',
          transition: 'background 0.15s ease, border-color 0.15s ease',
          opacity: uploading ? 0.7 : 1
        }}
      >
        {uploading ? <Loader2 size={25} style={{ margin: '0 auto 8px' }} /> : <UploadCloud size={27} style={{ margin: '0 auto 8px', color: '#bd94ff' }} />}
        <strong style={{ display: 'block', fontSize: 14 }}>
          {uploading ? 'Enviando imagens...' : dragging ? 'Solte as imagens aqui' : 'Arraste e solte suas imagens aqui'}
        </strong>
        <div style={{ fontSize: 12, opacity: 0.7, marginTop: 5 }}>
          ou escolha arquivos salvos no seu dispositivo
        </div>
        <button
          type="button"
          onClick={event => {
            event.stopPropagation();
            inputRef.current?.click();
          }}
          disabled={uploading || !variant?.id}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            marginTop: 12,
            padding: '9px 13px',
            border: 0,
            borderRadius: 8,
            cursor: uploading ? 'wait' : 'pointer',
            background: '#7138c8',
            color: '#fff'
          }}
        >
          <ImagePlus size={16} />
          Selecionar imagens
        </button>
        <div style={{ fontSize: 11, opacity: 0.55, marginTop: 9 }}>
          JPG, PNG ou WebP · até 50 MB por imagem · múltiplos arquivos
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={uploading}
        onChange={uploadImages}
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          padding: 0,
          margin: -1,
          overflow: 'hidden',
          clip: 'rect(0, 0, 0, 0)',
          whiteSpace: 'nowrap',
          border: 0
        }}
      />

      {status && (
        <div role="status" style={{
          marginTop: 12,
          padding: '9px 11px',
          borderRadius: 7,
          fontSize: 12,
          background: statusError ? 'rgba(220,70,70,0.12)' : 'rgba(113,56,200,0.12)',
          color: statusError ? '#e57373' : 'inherit',
          overflowWrap: 'anywhere'
        }}>
          {uploading && <Loader2 size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />}
          {status}
        </div>
      )}

      {loading ? (
        <p style={{ fontSize: 13, opacity: 0.7 }}>Carregando fotos...</p>
      ) : images.length === 0 ? (
        <p style={{ fontSize: 13, opacity: 0.7 }}>
          Esta variação ainda não possui fotos.
        </p>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))',
          gap: 12,
          marginTop: 14
        }}>
          {images.map((image, index) => (
            <div key={image.id} style={{
              border: '1px solid var(--border, #444)',
              borderRadius: 9,
              padding: 8,
              minWidth: 0
            }}>
              <a href={image.image_url} target="_blank" rel="noreferrer" title="Abrir imagem em tamanho completo">
                <img
                  src={image.image_url}
                  alt={`Foto ${index + 1} de ${productName || 'variação'}`}
                  loading="lazy"
                  style={{
                    width: '100%',
                    height: 125,
                    objectFit: 'cover',
                    borderRadius: 6,
                    display: 'block'
                  }}
                />
              </a>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 6,
                marginTop: 8
              }}>
                <button
                  type="button"
                  onClick={() => setMainImage(image)}
                  disabled={index === 0}
                  title={index === 0 ? 'Foto principal' : 'Definir como foto principal'}
                  style={{
                    border: 0,
                    borderRadius: 6,
                    padding: 6,
                    cursor: index === 0 ? 'default' : 'pointer',
                    background: index === 0 ? 'rgba(113,56,200,0.18)' : 'var(--card, #222)',
                    color: 'inherit',
                    opacity: index === 0 ? 1 : 0.8
                  }}
                >
                  <Star size={15} fill={index === 0 ? 'currentColor' : 'none'} />
                </button>

                <button
                  type="button"
                  onClick={() => deleteImage(image)}
                  disabled={deletingId === image.id}
                  title="Excluir foto"
                  style={{
                    border: 0,
                    borderRadius: 6,
                    padding: 6,
                    cursor: 'pointer',
                    background: 'var(--card, #222)',
                    color: '#e57373'
                  }}
                >
                  {deletingId === image.id ? <Loader2 size={15} /> : <Trash2 size={15} />}
                </button>
              </div>

              {index === 0 && (
                <div style={{ fontSize: 11, color: '#b99aff', marginTop: 5 }}>
                  Foto principal
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
