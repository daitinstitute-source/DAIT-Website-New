# Image credits

Provenance for every stock photo used on this site. Kept out of `public/` on
purpose — it is a record for us, not a page for visitors.

## Why this file exists

The Pexels licence does **not** require attribution. We keep this record anyway
so that, years from now, anyone can answer "where did this image come from and
are we allowed to use it?" without guessing. An image whose origin nobody can
name is an image nobody can defend.

## The licence we rely on

All photos below come from **Pexels** (<https://www.pexels.com/license/>),
checked on 25 Dec 2026. In the licence's own words:

- "All photos and videos on Pexels are free to use."
- "Attribution is not required. Giving credit to the photographer or Pexels is
  not necessary but always appreciated."
- Permitted uses explicitly include "On your website, blog or app" and
  "Create unique ads, banners and marketing campaigns with photos from Pexels
  and promote your product."

What the licence forbids, quoted:

- "Identifiable people may not appear in a bad light or in a way that is offensive."
- "Don't sell unaltered copies of a photo or video, e.g. as a poster, print or
  on a physical product without modifying it first."
- "Don't imply endorsement of your product by people or brands on the imagery."
- "Don't redistribute or sell the photos and videos on other stock photo or
  wallpaper platforms."
- "Don't use the photos or videos as part of your trade-mark, design-mark,
  trade-name, business name or service mark."

**These are not public-domain images.** The photographer still holds copyright;
Pexels grants a free, broad licence to use them. That licence covers everything
this site does with them, but it is a grant, not an absence of rights.

**Two rules that follow from the restrictions, and that we must keep keeping:**

1. Never present a stock photo as DAIT's own centre, batch, faculty or students.
   That would imply the people in it endorse us. Alt text stays descriptive
   ("Students working at desktop computers in a computer lab"), never
   possessive ("our students").
2. Never use a stock photo in the logo, favicon or anything trade-mark-like.

## Blog covers and in-article photos

All cropped to 1200x675 (the house standard the blog detail page renders at
`aspect-[16/9]` and reuses as the OG image).

| File | Pexels photo | Photographer |
|---|---|---|
| `public/images/blog/ai-skills-freshers.jpg` | [Students Studying on Computers in Classroom](https://www.pexels.com/photo/students-studying-on-computers-in-classroom-5530515/) | Thành Đỗ |
| `public/images/blog/digital-marketing-career.jpg` | [Close-Up Shot of a Laptop Computer](https://www.pexels.com/photo/close-up-shot-of-a-laptop-computer-12969403/) | Atlantic Ambience |
| `public/images/blog/fresher-vs-professional.jpg` | [Focused tutor and student doing homework assignment using laptop](https://www.pexels.com/photo/focused-tutor-and-student-doing-homework-assignment-using-laptop-4308095/) | Ketut Subiyanto |
| `public/images/blog/how-to-become-a-data-analyst.jpg` | [Statistics Displayed on a Monitor](https://www.pexels.com/photo/statistics-displayed-on-a-monitor-5466250/) | Antoni Shkraba |
| `public/images/blog/will-ai-replace-developers.jpg` | [Man Writing a Code on a Computer and Laptop](https://www.pexels.com/photo/man-writing-a-code-on-a-computer-and-laptop-9553905/) | Mikhail Fesenko |
| `public/images/blog/data-analyst-at-work.jpg` | [Woman Coding on Computer](https://www.pexels.com/photo/woman-coding-on-computer-3861958/) | ThisIsEngineering |

## Consulting pages

Every live service page carries **its own hero and its own inline photograph**.
That is deliberate: a single stock set reused across seven pages reads as one
stock set reused across seven pages, and a hero backdrop should show the kind of
work the page is actually about.

Files live at `public/images/consulting/<page-key>/hero.jpg` (1800x900, used as
a low-opacity backdrop) and `.../inline.jpg` (1200x800 wide or 900x1200
portrait). The frontmatter key is `images` in each service's MDX; the page runs
both through `existingImage()`, so a typo degrades to no photograph rather than
to a broken image on a live sales page.

| Page key | Slot | Pexels photo | Photographer |
|---|---|---|---|
| `genai` | hero | [People Sitting on Swivel Chairs](https://www.pexels.com/photo/people-sitting-on-swivel-chairs-7580648/) | RDNE Stock project |
| `genai` | inline | [People in a Meeting while Standing](https://www.pexels.com/photo/people-in-a-meeting-while-standing-7581110/) | RDNE Stock project |
| `b2b-growth` | hero | [Woman Wearing a Blazer Holding White Printer Paper](https://www.pexels.com/photo/woman-wearing-a-blazer-holding-white-printer-paper-7580637/) | RDNE Stock project |
| `b2b-growth` | inline | [People Talking in the Office](https://www.pexels.com/photo/people-talking-in-the-office-7580644/) | RDNE Stock project |
| `training` | hero | [Man in Black Long Sleeve Shirt Standing In Front of his Colleagues](https://www.pexels.com/photo/man-in-black-long-sleeve-shirt-standing-in-front-of-his-colleagues-7581114/) | RDNE Stock project |
| `training` | inline | [Man in Black Dress Shirt Holding a Whiteboard](https://www.pexels.com/photo/man-in-black-dress-shirt-holding-a-whiteboard-7581122/) | RDNE Stock project |
| `demand-gen` | hero | [A Woman in the Office Holding a Document with with Graphs](https://www.pexels.com/photo/a-woman-in-the-office-holding-a-document-with-with-graphs-7845035/) | RDNE Stock project |
| `demand-gen` | inline | [Woman Holding Papers Standing Next to a Charts Bulletin](https://www.pexels.com/photo/woman-holding-papers-standing-next-to-a-charts-bulletin-9304688/) | Mikhail Nilov |
| `manufacturing` | hero | [Indian Textile Factory Workers Operating Machinery](https://www.pexels.com/photo/indian-textile-factory-workers-operating-machinery-31212955/) | EqualStock IN |
| `manufacturing` | inline | [Men Inside an Office](https://www.pexels.com/photo/men-inside-an-office-7581016/) | RDNE Stock project |
| `sales-enablement` | hero | [Men Standing in the Middle of an Office](https://www.pexels.com/photo/men-standing-in-the-middle-of-an-office-7580824/) | RDNE Stock project |
| `sales-enablement` | inline | [Man in Blue Dress Shirt Beside Woman in Gray Long Sleeve Dress](https://www.pexels.com/photo/man-in-blue-dress-shirt-beside-woman-in-gray-long-sleeve-dress-7580636/) | RDNE Stock project |
| `vendor-advisory` | hero | [Colleagues Sitting by Table at Office](https://www.pexels.com/photo/colleagues-sitting-by-table-at-office-8101931/) | Mikhail Nilov |
| `vendor-advisory` | inline | [Discussion in Conference Room](https://www.pexels.com/photo/discussion-in-conference-room-7964412/) | Felicity Tai |

### Standing constraints on these photographs

The owner asked for South Asian and East Asian faces across the consulting
pages, and for men and women in both. The set above was picked on that basis.
Two rules go with it, and the alt text is where they are enforced:

1. **Never imply the people are DAIT's staff, consultants or clients.** Alt text
   describes what is in the frame — "three colleagues at a conference table" —
   and never who they are. This is a Pexels licence condition as well as an
   honesty one: the licence forbids implying endorsement by people shown in the
   imagery.
2. **Never caption one as a DAIT engagement, office, centre or workshop.**

The hero images are decoration, so they render with an empty `alt` inside an
`aria-hidden` backdrop. A backdrop a screen reader announces is noise.

The underlying risk has not gone away: a generic "consulting team" photo costs a
consulting page credibility, because every buyer has seen the same faces on
fifty other sites. Keep them supporting the copy, never standing in for proof.

Retired: `engagement-board.jpg` (cottonbro studio), `working-session.jpg`
(Felicity Tai) and `review-meeting.jpg` (Alena Darmel) were shared across all
service pages before the per-page set replaced them. The Felicity Tai frame
survives as `vendor-advisory/inline.jpg`; the other two were removed, the Alena
Darmel one because it did not meet the faces brief.

## Not recorded here

`public/images/blog/which-it-course-after-graduation.jpg` predates this file and
its source was not written down at the time. Replace it when convenient, or
track down its origin and add the row.

Photographs of real people connected to DAIT (leadership portraits, centre
photos) are not stock and are not listed here — they are supplied by the
institute.

## Adding a new image

1. Pexels or Pixabay only, and only real photographs — no AI-generated images,
   no illustrations.
2. Download and self-host it. Never hotlink to the stock site.
3. Crop to 1200x675, JPEG, under 200 KB.
4. Add a row above with the photo page URL and the photographer's name.
