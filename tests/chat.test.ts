import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

interface MockChatRecord {
  id: string;
  room: string;
  nickname: string;
  body: string;
  ipHash: string;
  hidden: boolean;
  flags: number;
  createdAt: Date;
}

const mockMessages: MockChatRecord[] = [];

vi.mock("@/lib/prisma", () => ({
  prisma: {
    chatMessage: {
      findMany: vi.fn(
        async ({
          where,
          take,
        }: {
          where: { room: string; hidden: boolean; createdAt: { gt: Date } };
          take?: number;
        }) => {
          return mockMessages
            .filter(
              (m) =>
                m.room === where.room &&
                m.hidden === where.hidden &&
                m.createdAt > where.createdAt.gt
            )
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .slice(0, take ?? 100)
            .map(({ id, nickname, body, createdAt }) => ({
              id,
              nickname,
              body,
              createdAt,
            }));
        }
      ),
      count: vi.fn(
        async ({
          where,
        }: {
          where: { ipHash: string; createdAt: { gte: Date } };
        }) => {
          return mockMessages.filter(
            (m) =>
              m.ipHash === where.ipHash && m.createdAt >= where.createdAt.gte
          ).length;
        }
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { room: string; nickname: string; body: string; ipHash: string };
        }) => {
          const created: MockChatRecord = {
            id: `msg-${mockMessages.length + 1}`,
            room: data.room,
            nickname: data.nickname,
            body: data.body,
            ipHash: data.ipHash,
            hidden: false,
            flags: 0,
            createdAt: new Date(),
          };
          mockMessages.push(created);
          return {
            id: created.id,
            nickname: created.nickname,
            body: created.body,
            createdAt: created.createdAt,
          };
        }
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { flags?: { increment: number }; hidden?: boolean };
        }) => {
          const found = mockMessages.find((m) => m.id === where.id);
          if (!found) {
            throw new Error("Record not found");
          }
          if (data.flags?.increment) {
            found.flags += data.flags.increment;
          }
          if (typeof data.hidden === "boolean") {
            found.hidden = data.hidden;
          }
          return {
            id: found.id,
            flags: found.flags,
            hidden: found.hidden,
          };
        }
      ),
    },
  },
}));

import { GET as chatGet, POST as chatPost } from "@/app/api/chat/route";
import { POST as flagPost } from "@/app/api/chat/[id]/flag/route";

describe("Community Chat API (/api/chat)", () => {
  beforeEach(() => {
    mockMessages.length = 0;
    process.env.CHAT_SALT = "test-salt";
  });

  it("rejects invalid rooms on GET and POST", async () => {
    const getRes = await chatGet(
      new NextRequest("http://localhost:3000/api/chat?room=invalid")
    );
    expect(getRes.status).toBe(400);

    const postRes = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.1" },
        body: JSON.stringify({ room: "delhi", nickname: "Asha", body: "Hello" }),
      })
    );
    expect(postRes.status).toBe(400);
  });

  it("validates nickname, body length, and rejects links/profanity", async () => {
    const shortNick = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.2" },
        body: JSON.stringify({ room: "mumbai", nickname: "A", body: "Water rising" }),
      })
    );
    expect(shortNick.status).toBe(400);

    const linkBody = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.2" },
        body: JSON.stringify({
          room: "mumbai",
          nickname: "Asha",
          body: "Check https://spam.example.com",
        }),
      })
    );
    expect(linkBody.status).toBe(400);
  });

  it("creates and fetches messages, and enforces 5 msgs / 30s rate limit", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await chatPost(
        new NextRequest("http://localhost:3000/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.3" },
          body: JSON.stringify({
            room: "pune",
            nickname: "Rohan",
            body: `Update ${i + 1}`,
          }),
        })
      );
      expect(res.status).toBe(201);
    }

    const limited = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.3" },
        body: JSON.stringify({
          room: "pune",
          nickname: "Rohan",
          body: "Update 6",
        }),
      })
    );
    expect(limited.status).toBe(429);

    const getRes = await chatGet(
      new NextRequest("http://localhost:3000/api/chat?room=pune")
    );
    expect(getRes.status).toBe(200);
    const data = (await getRes.json()) as { messages: Array<{ body: string }> };
    expect(data.messages).toHaveLength(5);
  });

  it("hides message after 3 flags and returns ok:true even for missing id", async () => {
    const createRes = await chatPost(
      new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.4" },
        body: JSON.stringify({
          room: "konkan",
          nickname: "Meera",
          body: "Road clear near Chiplun",
        }),
      })
    );
    const { message } = (await createRes.json()) as { message: { id: string } };

    for (let i = 0; i < 3; i++) {
      const flagRes = await flagPost(
        new NextRequest(`http://localhost:3000/api/chat/${message.id}/flag`, {
          method: "POST",
        }),
        { params: Promise.resolve({ id: message.id }) }
      );
      expect(flagRes.status).toBe(200);
      expect(await flagRes.json()).toEqual({ ok: true });
    }

    const listRes = await chatGet(
      new NextRequest("http://localhost:3000/api/chat?room=konkan")
    );
    const listData = (await listRes.json()) as { messages: unknown[] };
    expect(listData.messages).toHaveLength(0);

    const missingRes = await flagPost(
      new NextRequest("http://localhost:3000/api/chat/nonexistent/flag", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "nonexistent" }) }
    );
    expect(missingRes.status).toBe(200);
    expect(await missingRes.json()).toEqual({ ok: true });
  });
});
