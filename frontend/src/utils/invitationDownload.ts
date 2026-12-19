import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'

function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'celebration'
  )
}

export async function downloadInvitationAsPng(
  element: HTMLElement,
  eventName: string,
): Promise<void> {
  // Ensure web fonts (script & serif) are fully loaded before capturing
  await document.fonts.ready

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 3, // Crisp 3x resolution for sharing & retina displays
    backgroundColor: '#fcf8f2', // Matches your warm ivory card background
  })

  const link = document.createElement('a')
  link.download = `${slugifyFilename(eventName)}-invitation.png`
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function downloadInvitationAsPdf(
  element: HTMLElement,
  eventName: string,
): Promise<void> {
  await document.fonts.ready

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 3,
    backgroundColor: '#fcf8f2',
  })

  const rect = element.getBoundingClientRect()
  const width = rect.width || 600
  const height = rect.height || 450
  const orientation = width > height ? 'landscape' : 'portrait'

  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [width, height],
  })

  pdf.addImage(dataUrl, 'PNG', 0, 0, width, height)
  pdf.save(`${slugifyFilename(eventName)}-invitation.pdf`)
}