      {showCategory && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          zIndex: 1100,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 15
        }}>
          <form
            onSubmit={createCategory}
            style={{
              width: '100%',
              maxWidth: 400,
              background: 'var(--card, #171717)',
              border: '1px solid var(--border, #444)',
              borderRadius: 14,
              padding: 22
            }}
          >
            <h3 style={{ marginTop: 0 }}>Nova categoria</h3>

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Nome *</label>
              <input
                style={inputStyle}
                value={categoryForm.name}
                onChange={e => setCategoryForm({
                  ...categoryForm,
                  name: e.target.value
                })}
                placeholder="Ex.: Camisetas"
                required
              />
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Sigla do código *</label>
              <input
                style={inputStyle}
                value={categoryForm.prefix}
                onChange={e => setCategoryForm({
                  ...categoryForm,
                  prefix: e.target.value.toUpperCase()
                })}
                placeholder="Ex.: CAM"
                maxLength={10}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                style={buttonStyle}
                onClick={() => setShowCategory(false)}
              >
                Cancelar
              </button>
              <button type="submit" style={primaryButton}>
                <Plus size={16} /> Criar categoria
              </button>
            </div>
          </form>
        </div>
      )}

      {showBarcodePrinter && (
        <BarcodeLabelPrinter
          products={products}
          variantsByProduct={variantsByProduct}
          onClose={() => setShowBarcodePrinter(false)}
        />
      )}
    </div>
  );
}
