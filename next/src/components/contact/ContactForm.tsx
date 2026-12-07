'use client'

import Link from 'next/link'
import { FormEvent, useEffect, useId, useMemo, useState } from 'react'
import type { Locale } from '@/i18n-config'
import { INQUIRY_MESSAGE_LIMIT, submitContactMessage, type InquiryContext } from '@/lib/contact-api'

type ContactFormLabels = {
  name: string
  email: string
  message: string
  submit: string
}

type ContactFormInitialValues = {
  name: string
  email: string
  message: string
}

type ContactFormProps = {
  lang: Locale
  pagePath: string
  labels: ContactFormLabels
  initialValues: ContactFormInitialValues
  product?: { slug: string; model: string }
  context?: InquiryContext
}

const STATUS_COPY = {
  en: {
    sending: 'Sending...',
    success: 'Message sent. We will reply soon.',
    error: 'Could not send your message. Try again later.',
    required: 'Please fill in your name, email, and message.',
    product: 'Product inquiry',
    draft: 'Your draft stays in this browser tab and is cleared after a successful submission.',
    limit: 'Character limit reached. Additional text is kept, but must be shortened before sending.',
    exceeded: 'Your message exceeds the character limit. Your text is kept; please shorten it before sending.',
  },
  zh: {
    sending: '发送中...',
    success: '留言已发送，我们会尽快回复。',
    error: '暂时无法发送，请稍后再试。',
    required: '请填写姓名、邮箱和留言。',
    product: '咨询产品',
    draft: '草稿保存在当前浏览器标签页中，发送成功后清除。',
    limit: '已达到字数上限。继续输入的内容会保留，但发送前需要删减。',
    exceeded: '留言超出字数上限，内容已保留，请删减后再发送。',
  },
}

type StatusState = {
  kind: 'idle' | 'sending' | 'success' | 'error'
  message: string
}

export function ContactForm({ lang, pagePath, labels, initialValues, product, context }: ContactFormProps) {
  const copy = useMemo(() => STATUS_COPY[lang] || STATUS_COPY.en, [lang])
  const [values, setValues] = useState(initialValues)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<StatusState>({ kind: 'idle', message: '' })
  const prefix = useId()
  const draftKey = `cooyue:contact-draft:v1:${product?.slug || 'general'}`
  const messageLimit = INQUIRY_MESSAGE_LIMIT
  const { name, email, message } = values
  const overLimit = message.length > messageLimit

  useEffect(() => {
    let restored = { name: initialValues.name, email: initialValues.email, message: initialValues.message }
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(draftKey) || 'null')
      if (saved && ['name', 'email', 'message'].every((field) => typeof saved[field] === 'string')) {
        restored = { name: saved.name, email: saved.email, message: saved.message }
      }
    } catch {}
    setValues(restored)
    setReady(true)
    setStatus({ kind: 'idle', message: '' })
  }, [draftKey, initialValues.name, initialValues.email, initialValues.message])

  function updateField(field: keyof ContactFormInitialValues, value: string) {
    const updated = { ...values, [field]: value }
    setValues(updated)
    try { window.sessionStorage.setItem(draftKey, JSON.stringify(updated)) } catch {}
    if (status.kind !== 'idle') setStatus({ kind: 'idle', message: '' })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || status.kind === 'sending') return

    if (overLimit) {
      setStatus({ kind: 'error', message: copy.exceeded })
      return
    }

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedMessage = message.trim()

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      setStatus({ kind: 'error', message: copy.required })
      return
    }

    setStatus({ kind: 'sending', message: copy.sending })

    try {
      let sourcePath = context?.sourcePath || (product ? `/${lang}/products/${product.slug}` : '')
      if (!sourcePath) {
        try {
          const origin = JSON.parse(window.sessionStorage.getItem('cooyue:inquiry-origin') || 'null')
          if (origin && typeof origin.sourcePath === 'string' && Date.now() - origin.savedAt < 30 * 60 * 1000) sourcePath = origin.sourcePath
        } catch {}
      }
      if (!sourcePath && !window.location.pathname.endsWith('/contact')) sourcePath = window.location.pathname
      await submitContactMessage({
        name: trimmedName,
        email: trimmedEmail,
        message: trimmedMessage,
        lang,
        pagePath,
        context: { ...context, sourcePath, ...(product ? { productSlug: product.slug, productModel: product.model } : {}) },
      })

      setValues({ name: '', email: '', message: '' })
      try { window.sessionStorage.removeItem(draftKey) } catch {}
      try { window.sessionStorage.removeItem('cooyue:inquiry-origin') } catch {}
      setStatus({ kind: 'success', message: copy.success })
    } catch (error) {
      console.error('[ContactForm] submit failed:', error)
      setStatus({ kind: 'error', message: copy.error })
    }
  }

  const statusColor =
    status.kind === 'error' ? '#b42318' : status.kind === 'success' ? '#067647' : '#475467'

  return (
    <div className="contact-page__left">
      <div className="contact-page__form-box">
        <form className="contact-page__form" onSubmit={handleSubmit}>
          {product && (
            <p className="contact-page__product">
              {copy.product}: <Link href={`/${lang}/products/${product.slug}`}>{product.model}</Link>
            </p>
          )}
          <div className="row">
            <div className="col-xl-12">
              <div className="contact-page__input-box">
                <input
                  type="text"
                  placeholder={labels.name}
                  name="name"
                  value={name}
                  onChange={(event) => updateField('name', event.target.value)}
                  aria-label={labels.name}
                  autoComplete="name"
                  maxLength={100}
                  required
                  disabled={!ready || status.kind === 'sending'}
                />
              </div>
            </div>
            <div className="col-xl-12">
              <div className="contact-page__input-box">
                <input
                  type="email"
                  placeholder={labels.email}
                  name="email"
                  value={email}
                  onChange={(event) => updateField('email', event.target.value)}
                  aria-label={labels.email}
                  autoComplete="email"
                  maxLength={100}
                  required
                  disabled={!ready || status.kind === 'sending'}
                />
              </div>
            </div>
          </div>

          <div className="row">
            <div className="col-xl-12">
              <div className="contact-page__input-box text-message-box">
                <textarea
                  name="message"
                  placeholder={labels.message}
                  value={message}
                  onChange={(event) => updateField('message', event.target.value)}
                  aria-label={labels.message}
                  aria-describedby={`${prefix}-count ${prefix}-limit`}
                  aria-invalid={overLimit || undefined}
                  required
                  disabled={!ready || status.kind === 'sending'}
                ></textarea>
              </div>
              <p id={`${prefix}-count`} className="contact-page__message-count">
                {message.length} / {messageLimit}
              </p>
              <p id={`${prefix}-limit`} role="status" aria-live="polite" className="contact-page__message-limit">
                {overLimit ? copy.exceeded : message.length === messageLimit ? copy.limit : ''}
              </p>
              <div className="contact-page__btn-box">
                <button type="submit" className="thm-btn contact-page__btn" disabled={!ready || overLimit || status.kind === 'sending'}>
                  {status.kind === 'sending' ? copy.sending : labels.submit}
                </button>
              </div>
              <p className="contact-page__draft-note">{copy.draft}</p>
              <p className="contact-page__draft-note">{lang === 'zh' ? '邮件会附带当前产品或来源页面，便于销售理解您的需求；不会占用留言字数。' : 'The email includes the product or referring page to help sales understand your request, without using your message allowance.'}</p>
              {status.message ? (
                <p
                  role="status"
                  aria-live="polite"
                  style={{
                    marginTop: '12px',
                    minHeight: '20px',
                    color: statusColor,
                    fontSize: '14px',
                    lineHeight: 1.5,
                  }}
                >
                  {status.message}
                </p>
              ) : null}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
